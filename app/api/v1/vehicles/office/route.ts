import { NextRequest } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/db';
import { getSetting } from '@/lib/tenant';
import { requireMobileContext } from '@/lib/api/v1-auth';
import { ok, fail, parseCursorPaging } from '@/lib/api/v1-envelope';
import { followUps, officeBlocked, queueConditions } from '@/lib/autofinance/followUps';
import { writeAudit } from '@/lib/audit';

const kindSchema = z.enum(['documents', 'gps', 'termination', 'dormant']);
const partnerFields = {
  phone: z.string().trim().max(40).nullish(), address: z.string().trim().max(2000).nullish(),
  notes: z.string().trim().max(2000).nullish(), commissionRate: z.number().min(0).max(100).nullish(),
};
const changes = z.discriminatedUnion('action', [
  z.object({ ...partnerFields, action: z.literal('partner'), type: z.enum(['dealer', 'broker']), name: z.string().trim().min(1).max(190) }),
  z.object({ action: z.literal('archive'), id: z.string().min(1), updatedAt: z.iso.datetime() }),
  z.object({ ...partnerFields, type: z.enum(['broker','dealer']).optional(), status: z.enum(['active','inactive']).optional(), action: z.literal('rename'), id: z.string().min(1).max(191),
    updatedAt: z.iso.datetime(), name: z.string().trim().min(1).max(190) }),
  z.object({ action: z.literal('follow'), kind: kindSchema, subjectId: z.string().min(1).max(100),
    due: z.iso.date(), done: z.boolean(), revision: z.int().nonnegative(), months: z.union([z.literal(6), z.literal(12)]).default(6) }),
]);

async function office(req: NextRequest) {
  const auth = await requireMobileContext(req);
  if (auth.response) return auth.response;
  const { tenantId, branchId, appType, role, userId } = auth.context;
  if (!branchId || appType !== 'autofinance' || !['admin', 'superadmin', 'developer'].includes(role) ||
      await getSetting(tenantId, 'mobile_auto_office', '0') !== '1') return fail('Forbidden', 403);
  return { scope: { tenantId, branchId, appType }, userId, role };
}

export async function GET(req: NextRequest) {
  const auth = await office(req);
  if (auth instanceof Response) return auth;
  const { scope, userId, role } = auth;
  const params = new URL(req.url).searchParams;
  const tab = params.get('kind');
  const { cursor, limit: raw } = parseCursorPaging(req.url);
  const limit = Math.floor(raw);
  const page = { ...(cursor ? { id: { gt: cursor } } : {}) };
  const options = { orderBy: { id: 'asc' as const }, take: limit + 1 };
  if (tab === 'partners') {
    const partners = await prisma.financePartner.findMany({
      where: { ...scope, deletedAt: null, ...page }, ...options,
      select: { id: true, name: true, type: true, status: true, updatedAt: true, address: true, phone: true, notes: true, commissionRate: true },
    });
    return ok({ rows: partners.slice(0, limit), next: partners.length > limit ? partners[limit - 1].id : null });
  }
  const parsed = kindSchema.safeParse(tab);
  if (!parsed.success) return fail('Invalid request', 400);
  const kind = parsed.data;
  const filters = queueConditions(scope, params.get('months') === '12' ? 12 : 6);
  const list = kind === 'gps'
    ? (await prisma.customer.findMany({ where: { ...filters.gps, ...page }, ...options,
        select: { id: true, name: true, customerCode: true } })).map(c => ({ id: c.id, name: c.name, code: c.customerCode }))
    : (await prisma.loan.findMany({ where: { ...filters[kind], ...page }, ...options,
        select: { id: true, loanCode: true, customer: { select: { name: true } } } }))
        .map(l => ({ id: l.id, name: l.customer.name, code: l.loanCode }));
  const [tasks, blocked] = await Promise.all([followUps(scope, kind, list.map(r => r.id)), officeBlocked(scope)]);
  return ok({
    rows: list.slice(0, limit).map(row => {
      const task = tasks.get(row.id);
      return { ...row, task, canEdit: !blocked && (!task || task.ownerId === userId || role !== 'admin') };
    }), blocked, next: list.length > limit ? list[limit - 1].id : null,
  });
}

export async function POST(req: NextRequest) {
  const auth = await office(req);
  if (auth instanceof Response) return auth;
  const { scope, userId, role } = auth;
  const parsed = changes.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('Invalid request', 400);
  const input = parsed.data;
  const actor = { tenantId: scope.tenantId, userId };
  try {
    if (input.action === 'rename' || input.action === 'archive') {
      const archive = input.action === 'archive';
      const update = archive ? { deletedAt: new Date(), status: 'inactive' } : {
        name: input.name, type: input.type, status: input.status, phone: input.phone,
        address: input.address, notes: input.notes, commissionRate: input.commissionRate,
      };
      return await prisma.$transaction(async tx => {
        const where = { ...scope, id: input.id, deletedAt: null };
        const prior = await tx.financePartner.findFirst({ where, select: { name: true, type: true, status: true, commissionRate: true } });
        if (!prior) return fail('Not found', 404);
        const updated = await tx.financePartner.updateMany({
          where: { ...where, updatedAt: new Date(input.updatedAt) }, data: update,
        });
        if (!updated.count) return fail('Conflict', 409);
        await writeAudit({ ...actor, action: archive ? 'delete' : 'update', entityType: 'finance_partner',
          entityId: input.id, oldValue: prior, newValue: update }, tx);
        return ok({ id: input.id });
      });
    }
    if (input.action === 'partner') {
      return await prisma.$transaction(async tx => {
        const row = await tx.financePartner.create({ data: { ...scope, type: input.type, name: input.name, phone: input.phone, address: input.address, notes: input.notes, commissionRate: input.commissionRate } });
        await writeAudit({ ...actor, action: 'create', entityType: 'finance_partner', entityId: row.id, newValue: input }, tx);
        return ok({ id: row.id });
      });
    }
    if (await officeBlocked(scope)) return fail('Conflict', 409);
    const { kind, subjectId, revision, done } = input;
    const key = { ...scope, kind, subjectId };
    const filters = queueConditions(scope, input.months);
    return await prisma.$transaction(async tx => {
      const subject = kind === 'gps'
        ? await tx.customer.findFirst({ where: { ...filters.gps, id: subjectId }, select: { id: true } })
        : await tx.loan.findFirst({ where: { ...filters[kind], id: subjectId }, select: { id: true } });
      if (!subject) return fail('Not found', 404);
      const prior = await tx.autoFollowUp.findFirst({ where: key });
      if (prior && prior.ownerId !== userId && role === 'admin') return fail('Forbidden', 403);
      if ((prior?.revision ?? 0) !== revision || (!prior && done)) return fail('Conflict', 409);
      const data = { dueDate: new Date(input.due), done, ownerId: userId };
      const task = prior
        ? await tx.autoFollowUp.update({ where: { id: prior.id, ...key, revision }, data: { ...data, revision: { increment: 1 } } })
        : await tx.autoFollowUp.create({ data: { ...key, ...data } });
      await writeAudit({ ...actor, action: 'follow_up', entityType: 'auto_follow_up', entityId: task.id,
        oldValue: prior, newValue: task }, tx);
      return ok({ id: task.id, revision: task.revision });
    });
  } catch (err) {
    if (err && typeof err === 'object' && 'code' in err && ['P2002', 'P2025'].includes(String(err.code))) {
      return fail('Conflict', 409);
    }
    return fail('Request failed', 500);
  }
}
