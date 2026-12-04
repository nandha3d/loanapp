import prisma from '@/lib/db';
import { assertSandboxPolicyAuthority, type NidhiPolicyActor } from '../policyStore';

export function listNidhiDepositAccounts(
  actor: NidhiPolicyActor, { query, cursor, limit }: { query: string; cursor: string | null; limit: number },
) {
  const { tenantId, appType, branchId } = actor;
  return prisma.$transaction(async (tx) => {
    await assertSandboxPolicyAuthority(tx, actor, 'evaluate');
    const rows = await tx.nidhiDepositAccount.findMany({
      where: { tenantId, appType, branchId, id: cursor ? { gt: cursor } : undefined,
        memberProfile: { tenantId, appType, branchId, customer: { deletedAt: null, tenantId, appType, branchId } },
        ...(query ? { OR: [
          { accountNumber: { startsWith: query } },
          { memberProfile: { memberNumber: { startsWith: query } } },
          { memberProfile: { customer: { customerCode: { startsWith: query } } } },
        ] } : {}),
      },
      select: { id: true, accountNumber: true, kind: true, status: true, maturityDate: true, memberProfile: {
        select: { memberNumber: true, customer: { select: { name: true } } },
      } },
      orderBy: { id: 'asc' }, take: limit + 1,
    });
    const page = rows.slice(0, limit);
    const totals = await tx.nidhiDepositContribution.groupBy({
      by: ['accountId'], where: { tenantId, appType, branchId, accountId: { in: page.map(({ id }) => id) },
        event: { tenantId, appType, branchId, reversal: { is: null } } },
      _sum: { amount: true },
    });
    const posted = new Map(totals.map((item) => [item.accountId, item._sum.amount?.toFixed(2) ?? '0.00']));
    return { rows: page.map(({ memberProfile, maturityDate, ...row }) => ({
      ...row, memberNumber: memberProfile.memberNumber, name: memberProfile.customer.name,
      maturityDate: maturityDate.toISOString().slice(0, 10), postedPrincipal: posted.get(row.id) ?? '0.00',
    })), nextCursor: rows.length > limit ? page.at(-1)?.id ?? null : null };
  });
}
