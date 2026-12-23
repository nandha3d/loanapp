import type { Prisma } from '@prisma/client';

type EntityScope = { tenantId: string; appType: string };

/** Resolve candidates solely for entity-wide obligation checks. Never use PAN to merge legal titles. */
export async function readShareRestrictionIdentity(tx: Prisma.TransactionClient, scope: EntityScope, customerId: string, rawPan: string | null) {
  const pan = rawPan?.trim().toUpperCase();
  if (!pan || !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan)) return null;
  const customers = await tx.customer.findMany({ where: { ...scope, OR: [{ id: customerId }, { pan }] }, select: { id: true } });
  const customerIds = customers.map(({ id }) => id);
  const profiles = await tx.nidhiMemberProfile.findMany({
    where: { ...scope, customerId: { in: customerIds } }, select: { id: true, membershipStatus: true },
  });
  return { customerIds, profiles, profileIds: profiles.map(({ id }) => id) };
}
