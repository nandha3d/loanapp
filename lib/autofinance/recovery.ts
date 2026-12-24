import { z } from 'zod';
import prisma from '@/lib/db';
import { modulePath } from '@/types/modules';
import { businessDateKey } from './operations';

type Actor = { tenantId: string; branchId: string | null; appType: string; userId: string; role: string };
const text = z.string().trim().max(191);
const amount = z.string().regex(/^\d{1,10}(?:\.\d{1,2})?$/);
const notes = z.string().trim().max(4000).nullish();
const action = z.discriminatedUnion('action', [
  z.object({ action: z.literal('link'), loanId: text.min(1) }),
  z.object({ action: z.literal('flag'), reason: text.min(1) }),
  z.object({ action: z.literal('clear') }),
  z.object({ action: z.literal('seize'), seizedAt: z.iso.date(), yardLocation: text.min(1),
    seizedById: text.nullish(), seizedByName: text.nullish(), seizingCharges: amount, remarks: notes }),
  z.object({ action: z.literal('release'), recoveryId: text.min(1), releasedAt: z.iso.date(),
    chargesCollected: amount, paymentMode: z.enum(['cash','upi','bank_transfer','cheque']), releaseRemarks: notes }),
]);
export class RecoveryError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}
function scope(ctx: Actor, id: string) {
  const { tenantId, appType, role, branchId } = ctx;
  if (appType !== 'autofinance' || !['admin','superadmin','developer'].includes(role)) {
    throw new RecoveryError(403, 'Forbidden');
  }
  const branch = branchId ? { branchId } : {};
  const base = { tenantId, appType, deletedAt: null };
  return {
    vehicle: { id, ...base, customer: { ...base, ...branch } },
    loan: { ...base, ...branch },
    agent: { tenantId, ...branch, status: 'active', role: { in: ['agent','staff','admin'] } },
  };
}

export async function recoveryDetails(ctx: Actor, id: string) {
  const s = scope(ctx, id);
  const vehicle = await prisma.vehicle.findFirst({ where: s.vehicle,
    select: { customerId: true, registrationNo: true, status: true, updatedAt: true, repoFlag: true, loanId: true } });
  if (!vehicle) throw new RecoveryError(404, 'Vehicle not found');
  const loanWhere = { ...s.loan, customerId: vehicle.customerId };
  const loan = vehicle.loanId ? await prisma.loan.findFirst({ where: { ...loanWhere, id: vehicle.loanId },
    select: { loanCode: true, status: true } }) : null;
  if (vehicle.loanId && !loan) throw new RecoveryError(404, 'Loan not found');
  const [episodes, agents, loans] = await Promise.all([
    prisma.vehicleRecovery.findMany({ where: { tenantId: ctx.tenantId, vehicleId: id, loan: loanWhere },
      orderBy: [{ seizedAt: 'desc' }, { createdAt: 'desc' }],
      select: { id: true, status: true, seizedAt: true, seizedBy: { select: { name: true } },
        seizedByName: true, seizingCharges: true, yardLocation: true, remarks: true, releasedAt: true,
        releasedBy: { select: { name: true } }, releaseRemarks: true, releasePaymentId: true } }),
    prisma.user.findMany({ where: s.agent, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
    loan ? [] : prisma.loan.findMany({ where: { ...loanWhere, vehicle: null, status: 'active' },
      select: { id: true, loanCode: true }, orderBy: { loanCode: 'asc' } }),
  ]);
  const payments = await prisma.payment.findMany({ where: { tenantId: ctx.tenantId, loan: loanWhere,
    id: { in: episodes.flatMap(e => e.releasePaymentId ? [e.releasePaymentId] : []) }, paymentType: 'charges' },
    select: { id: true, amount: true, paymentMode: true } });
  return { ...vehicle, today: businessDateKey(), loan, loans, agents, episodes: episodes.map(e =>
    ({ ...e, payment: payments.find(p => p.id === e.releasePaymentId) })) };
}

export async function changeRecovery(ctx: Actor, id: string, input: unknown, version?: string) {
  const s = scope(ctx, id);
  const { tenantId, appType, userId } = ctx;
  const parsed = action.safeParse(input);
  if (!parsed.success) throw new RecoveryError(400, 'Invalid recovery details');
  const data = parsed.data;
  const stale = new RecoveryError(409, 'Vehicle changed. Refresh and try again.');
  return prisma.$transaction(async tx => {
    const v = await tx.vehicle.findFirst({ where: s.vehicle });
    if (!v) throw new RecoveryError(404, 'Vehicle not found');
    if (version && v.updatedAt.toISOString() !== version) throw stale;
    // Acquire the vehicle row before changing custody or booking any charges.
    const claim = await tx.vehicle.updateMany({ where: { ...s.vehicle, updatedAt: v.updatedAt, status: v.status,
      repoFlag: v.repoFlag, loanId: v.loanId }, data: { updatedAt: new Date(Math.max(Date.now(), v.updatedAt.getTime() + 1)) } });
    if (!claim.count) throw stale;
    const loanWhere = { ...s.loan, customerId: v.customerId };
    const open = await tx.vehicleRecovery.findFirst({ where: { tenantId, vehicleId: id, status: 'seized' } });
    if (open && data.action !== 'release') throw stale;
    if (v.loanId && !await tx.loan.findFirst({ where: { ...loanWhere, id: v.loanId }, select: { id: true } })) throw stale;
    if (data.action === 'link') {
      if (v.loanId || v.status !== 'active' || !await tx.loan.findFirst({ where: {
        ...loanWhere, id: data.loanId, status: 'active', vehicle: null }, select: { id: true } })) throw stale;
      await tx.vehicle.update({ where: { id }, data: { loanId: data.loanId } });
    } else if (data.action === 'release') {
      if (!open || open.id !== data.recoveryId || open.loanId !== v.loanId) throw stale;
      if (data.releasedAt < open.seizedAt.toISOString().slice(0,10) || data.releasedAt > businessDateKey())
        throw new RecoveryError(400, 'Invalid release date');
      const releasedAt = new Date(data.releasedAt);
      const payment = Number(data.chargesCollected) > 0 ? await tx.payment.create({ data: {
        tenantId, loanId: open.loanId, paymentType: 'charges', amount: data.chargesCollected,
        paymentMode: data.paymentMode, paymentDate: releasedAt, referenceNumber: 'SEIZE-' + open.id.slice(-8).toUpperCase(),
      } }) : null;
      await tx.vehicleRecovery.update({ where: { id: open.id, status: 'seized' }, data: {
        status: 'released', releasedAt, releasedById: userId, releasePaymentId: payment?.id ?? null,
        releaseRemarks: data.releaseRemarks || null } });
      await tx.vehicle.update({ where: { id }, data: { status: 'active', repoFlag: false, repoFlaggedAt: null, repoFlaggedById: null } });
      await tx.loan.updateMany({ where: { ...loanWhere, id: open.loanId, status: 'seized' }, data: { status: 'active' } });
    } else if (data.action === 'seize') {
      if (!v.loanId || v.status !== 'active') throw stale;
      if (data.seizedAt > businessDateKey()) throw new RecoveryError(400, 'Invalid seizure date');
      if (data.seizedById && !await tx.user.findFirst({ where: { ...s.agent, id: data.seizedById }, select: { id: true } }))
        throw new RecoveryError(400, 'Invalid agent');
      const seizedAt = new Date(data.seizedAt);
      const changed = await tx.loan.updateMany({ where: { ...loanWhere, id: v.loanId, status: { in: ['active','overdue','npa'] } }, data: { status: 'seized' } });
      if (!changed.count) throw stale;
      await tx.vehicleRecovery.create({ data: { vehicleId: id, tenantId, loanId: v.loanId, status: 'seized',
        seizedAt, seizedById: data.seizedById || null, seizedByName: data.seizedByName || null,
        yardLocation: data.yardLocation, seizingCharges: data.seizingCharges, remarks: data.remarks || null } });
      await tx.vehicle.update({ where: { id }, data: { repoFlag: true, repoFlaggedAt: seizedAt, repoFlaggedById: userId, status: 'seized' } });
    } else {
      const flag = data.action === 'flag';
      if (v.repoFlag === flag || v.status === 'seized') throw stale;
      await tx.vehicle.update({ where: { id }, data: {
        repoFlag: flag, repoFlaggedAt: flag ? new Date() : null, repoFlaggedById: flag ? userId : null } });
    }
    if (data.action === 'seize' || data.action === 'flag') {
      const seized = data.action === 'seize';
      await tx.systemNotification.create({ data: { tenantId, appType, type: 'danger',
        icon: seized ? 'car_crash' : 'directions_car', title: seized ? 'Vehicle seized' : 'Repo Flag Set',
        message: v.registrationNo + (seized ? ' was seized and moved to ' + data.yardLocation + '.' : ' flagged for repossession. Reason: ' + data.reason),
        link: modulePath(appType, '/vehicles/' + id) } });
    }
    await tx.auditLog.create({ data: { tenantId, userId, entityType: 'vehicle', entityId: id,
      action: data.action === 'flag' ? 'flag_repo' : data.action === 'clear' ? 'clear_repo_flag' : data.action,
      newValue: JSON.stringify(data) } });
    return { success: true };
  });
}
