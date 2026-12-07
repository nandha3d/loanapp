import { createHash } from 'node:crypto';
import { Prisma, type NidhiProvisioningRequest, type PrismaClient } from '@prisma/client';
import { ensureNidhiSandboxCoaAndPeriodInTx } from './activation';
import { issueNidhiRecoveryTokenInTx } from './authRecovery';
import { getNidhiEdition, NIDHI_APP_TYPE, NIDHI_CUSTOMER_WORKSPACE_FLAG } from './edition';

const editionId = 'NIDHI_CORE';
const bootstrapKey = 'nidhi_customer_demo_bootstrap';
const firstAdminKey = 'nidhi_customer_demo_first_admin';
export const NIDHI_DEMO_RESOURCES_PREPARED = 'resources_prepared';

type DemoRequest = Pick<NidhiProvisioningRequest, 'id' | 'slug' | 'legalName' | 'requestHash' | 'plan' | 'branchCount'>;
type DemoTarget = { origin: string; headOfficeName: string; targetIdentity: string[] };

function demoTargetReference({ targetIdentity, origin, headOfficeName }: DemoTarget) {
  return createHash('sha256')
    .update(JSON.stringify({ location: targetIdentity, origin, headOfficeName: headOfficeName.trim() }))
    .digest('hex');
}

function demoTargetBinding(request: DemoRequest, targetReference: string) {
  return JSON.stringify({ requestId: request.id, requestHash: request.requestHash, targetReference });
}

export function validateDemoRegistry(registry: string) {
  if (process.env.NODE_ENV === 'production') throw new Error('NIDHI_DEMO_REQUIRES_NON_PRODUCTION');
  const registryLocation = new URL(registry);
  if (registryLocation.protocol !== 'mysql:' || !['localhost', '127.0.0.1', '[::1]'].includes(registryLocation.hostname) ||
      !/^\/nidhi_sandbox_[a-z0-9_]+$/.test(registryLocation.pathname)) {
    throw new Error('NIDHI_DEMO_DATABASE_BOUNDARY_INVALID');
  }
  return registryLocation;
}

export function validateDemoDatabases(registry: string, target: string, origin: string, slug: string) {
  const registryLocation = validateDemoRegistry(registry);
  const targetLocation = new URL(target);
  const edition = getNidhiEdition({
    NODE_ENV: process.env.NODE_ENV,
    DEPLOYMENT_EDITION: editionId, NIDHI_ENVIRONMENT: 'sandbox', NIDHI_ORIGIN: origin,
    NIDHI_TENANT_ID: slug, DATABASE_URL: target,
  });
  if (registryLocation.pathname === targetLocation.pathname ||
      targetLocation.pathname !== `/nidhi_sandbox_${slug.replaceAll('-', '_')}` || !edition) {
    throw new Error('NIDHI_DEMO_DATABASE_BOUNDARY_INVALID');
  }
  return {
    edition,
    targetIdentity: [targetLocation.hostname, targetLocation.port || '3306', targetLocation.pathname],
  };
}

export async function loadValidatedDemoRequest(registry: PrismaClient, tenantId: string, requestId: string) {
  const request = await registry.nidhiProvisioningRequest.findFirst({
    where: { id: requestId, tenantId, edition: editionId, environment: 'local_demo',
      state: { in: ['validated', NIDHI_DEMO_RESOURCES_PREPARED] } },
    select: { id: true, slug: true, legalName: true, requestHash: true, plan: true, branchCount: true, state: true },
  });
  if (!request) throw new Error('NIDHI_DEMO_VALIDATED_REQUEST_REQUIRED');
  if (request.state === 'validated') {
    const plan = await registry.subscriptionPlanCatalog.findFirst({
      where: { plan: request.plan, isActive: true }, select: { maxBranches: true },
    });
    if (!plan || (plan.maxBranches > 0 && request.branchCount > plan.maxBranches)) {
      throw new Error('NIDHI_DEMO_PLAN_CHANGED');
    }
  }
  return request;
}

export async function prepareDemoResources(
  registry: PrismaClient,
  target: PrismaClient,
  controlTenantId: string,
  request: DemoRequest,
  input: DemoTarget,
) {
  if (process.env.NODE_ENV === 'production') throw new Error('NIDHI_DEMO_REQUIRES_NON_PRODUCTION');
  const tenantId = request.slug;
  const headOfficeName = input.headOfficeName.trim();
  if (headOfficeName.length < 2 || headOfficeName.length > 100) throw new Error('NIDHI_DEMO_BRANCH_NAME_INVALID');
  const targetReference = demoTargetReference(input);
  const binding = demoTargetBinding(request, targetReference);
  const enabledModules = JSON.stringify([NIDHI_APP_TYPE]);
  const key = { tenantId_key: { tenantId, key: bootstrapKey } };
  const registryScope = {
    id: request.id, tenantId: controlTenantId, edition: editionId, environment: 'local_demo', requestHash: request.requestHash,
  };

  await registry.$transaction(async (tx) => {
    const reserved = await tx.nidhiProvisioningRequest.updateMany({
      where: { ...registryScope, state: 'validated', targetReference: null },
      data: { targetReference },
    });
    if (reserved.count === 1) {
      await tx.auditLog.create({
        data: { tenantId: controlTenantId, entityId: request.id, entityType: 'nidhi_provisioning_request',
          action: 'nidhi_demo_target_reserved' },
      });
      return;
    }
    if (!(await tx.nidhiProvisioningRequest.findFirst({
      where: { ...registryScope, targetReference, state: { in: ['validated', NIDHI_DEMO_RESOURCES_PREPARED] } },
      select: { id: true },
    }))) {
      throw new Error('NIDHI_DEMO_TARGET_ALREADY_ASSIGNED');
    }
  });

  try {
    await target.$transaction(async (tx) => {
      const existing = await tx.appSetting.findUnique({ where: key, select: { value: true } });
      if (existing?.value === binding) return;
      // The dedicated schema must be empty of company data on its first bootstrap.
      if (existing || await tx.tenant.count() > 0) throw new Error('NIDHI_DEMO_TARGET_ALREADY_ASSIGNED');

      await tx.tenant.create({ data: { id: tenantId, slug: tenantId, name: request.legalName } });
      await tx.tenantSubscription.create({
        data: { tenantId, status: 'active', plan: request.plan, maxBranches: request.branchCount, enabledModules },
      });
      await tx.branch.create({ data: { tenantId, name: headOfficeName, code: 'HO', enabledModules } });
      await ensureNidhiSandboxCoaAndPeriodInTx(tx, tenantId, NIDHI_APP_TYPE);
      await tx.appSetting.create({ data: { tenantId, key: bootstrapKey, group: 'nidhi_provisioning', value: binding } });
    });
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || !['P2002', 'P2034'].includes(error.code)) throw error;
    const existing = await target.appSetting.findUnique({ where: key, select: { value: true } });
    if (existing?.value !== binding) throw error;
  }

  await registry.$transaction(async (tx) => {
    const where = { ...registryScope, targetReference };
    const changed = await tx.nidhiProvisioningRequest.updateMany({
      where: { ...where, state: 'validated' },
      data: { state: NIDHI_DEMO_RESOURCES_PREPARED },
    });
    if (changed.count === 1) {
      await tx.auditLog.create({
        data: { tenantId: controlTenantId, entityId: request.id, entityType: 'nidhi_provisioning_request',
          action: 'nidhi_demo_resources_prepared' },
      });
      return;
    }
    if (!(await tx.nidhiProvisioningRequest.findFirst({
      where: { ...where, state: NIDHI_DEMO_RESOURCES_PREPARED }, select: { id: true },
    }))) {
      throw new Error('NIDHI_DEMO_REGISTRY_STATE_CHANGED');
    }
  });

  return { requestId: request.id, tenantId, state: NIDHI_DEMO_RESOURCES_PREPARED, productionFinancialExecution: false };
}

export async function issueFirstDemoAdminInvite(
  registry: PrismaClient,
  target: PrismaClient,
  controlTenantId: string,
  request: DemoRequest,
  input: DemoTarget,
  administrator: { name: string; username: string; phone: string; email: string },
) {
  if (process.env.NODE_ENV === 'production') throw new Error('NIDHI_DEMO_REQUIRES_NON_PRODUCTION');
  const tenantId = request.slug;
  const targetReference = demoTargetReference(input);
  const confirmed = await registry.nidhiProvisioningRequest.findFirst({
    where: {
      id: request.id, tenantId: controlTenantId, edition: editionId, environment: 'local_demo',
      requestHash: request.requestHash, state: NIDHI_DEMO_RESOURCES_PREPARED, targetReference,
    },
    select: { id: true },
  });
  if (!confirmed) throw new Error('NIDHI_DEMO_PREPARED_REQUEST_REQUIRED');
  const enabledModules = JSON.stringify([NIDHI_APP_TYPE]);
  return target.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM tenants WHERE id = ${tenantId} FOR UPDATE`;
    const marker = await tx.appSetting.findUnique({ where: { tenantId_key: { tenantId, key: bootstrapKey } } });
    const branch = await tx.branch.findFirst({
      where: { tenantId, code: 'HO', name: input.headOfficeName.trim(), status: 'active', deletedAt: null },
    });
    if (marker?.value !== demoTargetBinding(request, targetReference) || !branch) {
      throw new Error('NIDHI_DEMO_TARGET_ALREADY_ASSIGNED');
    }

    const firstAdmin = await tx.appSetting.findUnique({ where: { tenantId_key: { tenantId, key: firstAdminKey } } });
    let userId: string;
    if (firstAdmin) {
      const user = await tx.user.findFirst({
        where: { id: firstAdmin.value, ...administrator, tenantId, appType: NIDHI_APP_TYPE,
          branchId: branch.id, role: 'superadmin', isPrimaryAdmin: true, status: 'active', deletedAt: null },
        select: { id: true, passwordHash: true },
      });
      if (!user || branch.superadminId !== user.id) throw new Error('NIDHI_DEMO_FIRST_ADMIN_ALREADY_ASSIGNED');
      if (user.passwordHash) return { accepted: true as const };
      userId = user.id;
    } else {
      if (branch.superadminId || await tx.user.count({ where: { tenantId } }) > 0) {
        throw new Error('NIDHI_DEMO_FIRST_ADMIN_ALREADY_ASSIGNED');
      }
      const user = await tx.user.create({
        data: { ...administrator, tenantId, appType: NIDHI_APP_TYPE, branchId: branch.id,
          role: 'superadmin', status: 'active', isPrimaryAdmin: true },
        select: { id: true },
      });
      userId = user.id;
      await tx.branch.update({ where: { id: branch.id }, data: { superadminId: user.id } });
      await tx.userBranchModule.create({ data: { userId, branchId: branch.id, enabledModules } });
      await tx.appSetting.create({
        data: { tenantId, key: firstAdminKey, group: 'nidhi_provisioning', value: userId },
      });
      await tx.appSetting.upsert({
        where: { tenantId_key: { tenantId, key: NIDHI_CUSTOMER_WORKSPACE_FLAG } },
        create: { tenantId, key: NIDHI_CUSTOMER_WORKSPACE_FLAG, group: 'features', value: '1' },
        update: { value: '1' },
      });
    }

    const invite = await issueNidhiRecoveryTokenInTx(tx, { tenantId, userId, kind: 'invite', issuedBy: null, ttlMinutes: 1440 });
    const locale = await tx.appSetting.findUnique({ where: { tenantId_key: { tenantId, key: 'language' } } });
    return { accepted: false as const, code: invite.code, language: locale?.value };
  });
}
