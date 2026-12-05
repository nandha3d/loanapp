import prisma from '@/lib/db';
import { normalizePhone } from '@/lib/pii';
import { assertSandboxPolicyAuthority, type NidhiPolicyActor } from '../policyStore';

export async function listNidhiMembers(
  actor: NidhiPolicyActor, { query, cursor, limit }: { query: string; cursor: string | null; limit: number },
) {
  const { tenantId, appType, branchId } = actor;
  const phone = /^[+\d ()-]+$/.test(query) ? normalizePhone(query) : '';
  return prisma.$transaction(async (tx) => {
    await assertSandboxPolicyAuthority(tx, actor, 'evaluate');
    const rows = await tx.nidhiMemberProfile.findMany({
      where: {
        tenantId, appType, branchId, id: cursor ? { gt: cursor } : undefined,
        customer: { tenantId, appType, branchId, deletedAt: null },
        ...(query ? { OR: [
          { memberNumber: { startsWith: query } },
          { customer: { customerCode: { startsWith: query } } },
          { customer: { name: { contains: query } } },
          ...(phone.length >= 7 ? [{ customer: { phone: { startsWith: phone } } }] : []),
        ] } : {}),
      },
      orderBy: { id: 'asc' }, take: limit + 1,
      select: { id: true, memberNumber: true, membershipStatus: true, customer: {
        select: { customerCode: true, name: true, kycStatus: true },
      } },
    });
    const page = rows.slice(0, limit);
    const totals = await tx.nidhiShareTransaction.groupBy({
      by: ['memberProfileId'],
      where: { tenantId, appType, branchId, memberProfileId: { in: page.map(({ id }) => id) },
        event: { tenantId, appType, branchId, reversal: { is: null } } },
      _sum: { shareCount: true },
    });
    const shares = new Map(totals.map((row) => [row.memberProfileId, row._sum.shareCount ?? 0]));
    return {
      rows: page.map(({ customer, ...member }) => ({ ...member, ...customer, shareCount: shares.get(member.id) ?? 0 })),
      nextCursor: rows.length > limit ? page.at(-1)?.id ?? null : null,
    };
  });
}
