import prisma from '@/lib/db';
import { businessDateKey, evaluateDayClosingGate } from './operations';

export type Office = { tenantId: string; branchId: string; appType: string };

export async function officeBlocked(scope: Office) {
  const [last, first] = await Promise.all([
    prisma.dayClosingLog.findMany({ where: scope, orderBy: { businessDate: 'desc' }, take: 10, select: { businessDate: true } }),
    prisma.loan.findFirst({ where: scope, orderBy: { createdAt: 'asc' }, select: { createdAt: true } }),
  ]);
  return evaluateDayClosingGate(last.map(r => r.businessDate.toISOString().slice(0, 10)), new Date(),
    first ? businessDateKey(first.createdAt) : null).blocked;
}

export function queueConditions(scope: Office, months: 6 | 12) {
  const now = new Date();
  const cutoff = new Date(now);
  cutoff.setMonth(cutoff.getMonth() - months);
  const active = { ...scope, deletedAt: null, status: { in: ['active', 'overdue'] } };
  return {
    documents: { ...active, OR: [{ vehicle: null }, { vehicle: { rcDocPath: null } },
      { customer: { profilePhoto: null } }, { customer: { aadharNumber: null } }] },
    termination: { ...active, endDate: { lt: now } },
    dormant: { ...active, payments: { none: { paymentDate: { gte: cutoff } } } },
    gps: { ...scope, deletedAt: null, status: 'active', lat: null, loans: { some: active } },
  };
}

export async function followUps(scope: Office, kind: string, subjectIds: string[]) {
  const tasks = await prisma.autoFollowUp.findMany({ where: { ...scope, kind, subjectId: { in: subjectIds } } });
  const owners = await prisma.user.findMany({
    where: { tenantId: scope.tenantId, branchId: scope.branchId, id: { in: tasks.map(t => t.ownerId) } },
    select: { id: true, name: true },
  });
  const names = new Map(owners.map(o => [o.id, o.name]));
  return new Map(tasks.map(t => [t.subjectId, { owner: names.get(t.ownerId), ownerId: t.ownerId,
    due: t.dueDate.toISOString().slice(0, 10), done: t.done, revision: t.revision }]));
}
