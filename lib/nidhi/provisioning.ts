import { createHash } from 'node:crypto';
import { Prisma, type NidhiProvisioningRequest } from '@prisma/client';
import type { Session } from 'next-auth';
import { auth } from '@/lib/auth';
import prisma from '@/lib/db';
import { getNidhiEdition } from './edition';
import type { ProvisioningRequestInput } from './provisioningContract';

const edition = 'NIDHI_CORE';
const auditEntity = 'nidhi_provisioning_request';

export function isNidhiProvisioningDeveloper(user: Session['user'] | undefined) {
  return Boolean(user?.id && user.role === 'developer' && process.env.NIDHI_CONTROL_PLANE_TENANT_ID &&
    user.tenantId === process.env.NIDHI_CONTROL_PLANE_TENANT_ID && !getNidhiEdition());
}

export async function getProvisioningAccess() {
  const session: (Session & { user: { nidhiProvisioningMfa?: true } }) | null = await auth();
  const user = session?.user;
  if (!user || !isNidhiProvisioningDeveloper(user)) return { kind: 'denied' } as const;

  const activeDeveloper = await prisma.user.findFirst({
    where: {
      id: user.id, tenantId: user.tenantId, role: 'developer', status: 'active', deletedAt: null,
      totpSecret: { not: null }, tenant: { status: 'active', deletedAt: null },
    },
    select: { id: true },
  });
  if (!activeDeveloper || user.nidhiProvisioningMfa !== true) {
    return { kind: 'mfa', tenantId: user.tenantId } as const;
  }
  return { kind: 'allowed', tenantId: user.tenantId, userId: activeDeveloper.id } as const;
}

type Actor = Extract<Awaited<ReturnType<typeof getProvisioningAccess>>, { kind: 'allowed' }>;

export async function listProvisioningRequests(actor: Actor) {
  return prisma.nidhiProvisioningRequest.findMany({
    where: { tenantId: actor.tenantId, edition },
    select: {
      id: true, slug: true, legalName: true, companyId: true, contact: true, domain: true,
      environment: true, plan: true, branchCount: true, state: true,
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: 50,
  });
}

export async function listProvisioningPlans() {
  return prisma.subscriptionPlanCatalog.findMany({
    where: { isActive: true },
    select: { plan: true, displayName: true },
    orderBy: [{ sortOrder: 'asc' }, { plan: 'asc' }],
  });
}

async function matchesBranchPlan(
  tx: Pick<Prisma.TransactionClient, 'subscriptionPlanCatalog'>,
  { plan, branchCount }: Pick<NidhiProvisioningRequest, 'plan' | 'branchCount'>,
) {
  const catalog = await tx.subscriptionPlanCatalog.findFirst({
    where: { plan, isActive: true },
    select: { maxBranches: true },
  });
  return Boolean(catalog && (catalog.maxBranches === 0 || branchCount <= catalog.maxBranches));
}

export async function createProvisioningRequest(actor: Actor, input: ProvisioningRequestInput) {
  const requestHash = createHash('sha256').update(JSON.stringify(input)).digest('hex');
  const existing = () => prisma.nidhiProvisioningRequest.findFirst({
    where: { id: input.id, tenantId: actor.tenantId, edition },
    select: { requestHash: true },
  });
  const previous = await existing();
  if (previous) return previous.requestHash === requestHash ? 'saved' : 'conflict';

  try {
    return await prisma.$transaction(async (tx) => {
      if (!(await matchesBranchPlan(tx, input))) return 'invalidPlan';
      await tx.nidhiProvisioningRequest.create({
        data: { ...input, tenantId: actor.tenantId, edition, requestHash },
      });
      await tx.auditLog.create({
        data: { tenantId: actor.tenantId, userId: actor.userId, entityType: auditEntity, entityId: input.id,
          action: 'nidhi_provisioning_draft_created' },
      });
      return 'saved';
    });
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error;
    return (await existing())?.requestHash === requestHash ? 'saved' : 'conflict';
  }
}

export async function validateProvisioningRequest(actor: Actor, id: string) {
  return prisma.$transaction(async (tx) => {
    const where = { id, tenantId: actor.tenantId, edition };
    const request = await tx.nidhiProvisioningRequest.findFirst({
      where,
      select: { environment: true, plan: true, branchCount: true, state: true },
    });
    if (!request) return 'invalidRequest';
    if (request.environment === 'hosted_uat') return 'hostedBlocked';
    if (!(await matchesBranchPlan(tx, request))) return 'invalidPlan';
    if (request.state === 'validated') return 'validated';
    if (request.state !== 'draft') return 'invalidRequest';

    const changed = await tx.nidhiProvisioningRequest.updateMany({
      where: { ...where, state: 'draft' },
      data: { state: 'validated' },
    });
    if (changed.count === 1) {
      await tx.auditLog.create({
        data: { tenantId: actor.tenantId, userId: actor.userId, entityType: auditEntity, entityId: id,
          action: 'nidhi_provisioning_draft_validated' },
      });
    }
    return 'validated';
  });
}
