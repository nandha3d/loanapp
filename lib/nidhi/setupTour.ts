import 'server-only';

import { z } from 'zod';
import prisma from '@/lib/db';
import { readAuthorityGrantsInTx } from './authority';
import { NIDHI_APP_TYPE } from './edition';
import { isProductionFinancialExecutionEnabled } from './execution/router';
import { getPhase1SetupOverview } from './phase1Setup';
import { getPhase2SetupOverview } from './phase2Setup';
import { getPhase3SetupOverview } from './phase3Setup';
import { getPhase4SetupOverview } from './phase4Setup';
import { getPhase5SetupOverview } from './phase5Setup';
import type { NidhiPolicyActor } from './policyStore';
import {
  buildTourSettingKey,
  computeTourRollup,
  createDefaultPersistedTourState,
  getTourStepsForRole,
  NIDHI_TOUR_SETTING_GROUP,
  NIDHI_TOUR_VERSION,
  type PersistedTourState,
  type TourFullStatePayload,
  type TourRoleScope,
  type TourStepProgress,
  type TourStepStatus,
  type TourSummaryPayload,
  type TourUserRoleProfile,
} from './setupTourCatalog';

const COMPANY_PROFILE_KEY = 'nidhi_company_profile';

const tourPatchSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('start'),
    stepId: z.string().trim().min(1).max(80).optional(),
  }).strict(),
  z.object({
    action: z.literal('visit'),
    stepId: z.string().trim().min(1).max(80),
  }).strict(),
  z.object({
    action: z.literal('minimize'),
    minimized: z.boolean(),
  }).strict(),
  z.object({
    action: z.literal('dismiss'),
  }).strict(),
  z.object({
    action: z.literal('dismiss_banner'),
  }).strict(),
  z.object({
    action: z.literal('reset'),
  }).strict(),
]);

export type TourPatchInput = z.infer<typeof tourPatchSchema>;

export function parseTourPatch(body: unknown): TourPatchInput | null {
  const parsed = tourPatchSchema.safeParse(body);
  return parsed.success ? parsed.data : null;
}

function parsePersistedState(
  raw: string | null | undefined,
  validStepIds: Set<string>,
  firstStepId: string,
): PersistedTourState {
  if (!raw) return createDefaultPersistedTourState(firstStepId);
  try {
    const parsed = JSON.parse(raw) as Partial<PersistedTourState>;
    const currentStepId =
      typeof parsed.currentStepId === 'string' && validStepIds.has(parsed.currentStepId)
        ? parsed.currentStepId
        : firstStepId;
    const visitedStepIds = Array.isArray(parsed.visitedStepIds)
      ? Array.from(new Set(parsed.visitedStepIds.filter((id): id is string => typeof id === 'string' && validStepIds.has(id))))
      : [];
    return {
      version: NIDHI_TOUR_VERSION,
      active: Boolean(parsed.active),
      minimized: Boolean(parsed.minimized),
      dismissedBanner: Boolean(parsed.dismissedBanner),
      currentStepId,
      visitedStepIds,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date(0).toISOString(),
    };
  } catch {
    return createDefaultPersistedTourState(firstStepId);
  }
}

function mapApprovalEvalStatus(
  evalStatus?: string | null,
  approvalStatus?: string | null,
): TourStepStatus {
  if (evalStatus === 'PASS' || evalStatus === 'READY' || evalStatus === 'EFFECTIVE') return 'completed';
  if (evalStatus === 'FAIL' || evalStatus === 'HELD' || evalStatus === 'SHORTFALL') return 'action_required';
  if (approvalStatus === 'SUBMITTED' || approvalStatus === 'WAITING_ON_REVIEW' || evalStatus === 'WAITING_ON_REVIEW') {
    return 'waiting_review';
  }
  return 'pending';
}

function mapCardStatus(status?: string | null): TourStepStatus {
  if (!status) return 'pending';
  const s = status.toUpperCase();
  if (s === 'ACTIVE' || s === 'READY' || s === 'PASS' || s === 'EFFECTIVE' || s === 'APPROVED' || s === 'READY_FOR_NEXT_PHASE') {
    return 'completed';
  }
  if (s === 'WAITING_ON_REVIEW' || s === 'AWAITING_REVIEW' || s === 'SUBMITTED' || s === 'PENDING_REVIEW') {
    return 'waiting_review';
  }
  if (s === 'HELD' || s === 'FAIL' || s === 'SHORTFALL' || s === 'REJECTED' || s === 'MISSING') {
    return 'action_required';
  }
  if (s === 'SANDBOX_SYNTHETIC_ONLY') return 'pending';
  return 'pending';
}

async function readPersistedState(
  tenantId: string,
  userId: string,
  branchId: string,
  validStepIds: Set<string>,
  firstStepId: string,
): Promise<PersistedTourState> {
  const key = buildTourSettingKey(userId, branchId);
  const row = await prisma.appSetting.findUnique({
    where: { tenantId_key: { tenantId, key } },
    select: { value: true },
  });
  return parsePersistedState(row?.value, validStepIds, firstStepId);
}

async function writePersistedState(
  tenantId: string,
  userId: string,
  branchId: string,
  next: PersistedTourState,
): Promise<PersistedTourState> {
  const key = buildTourSettingKey(userId, branchId);
  const stamped: PersistedTourState = {
    ...next,
    version: NIDHI_TOUR_VERSION,
    updatedAt: new Date().toISOString(),
  };
  await prisma.appSetting.upsert({
    where: { tenantId_key: { tenantId, key } },
    create: {
      tenantId,
      key,
      group: NIDHI_TOUR_SETTING_GROUP,
      value: JSON.stringify(stamped),
    },
    update: {
      group: NIDHI_TOUR_SETTING_GROUP,
      value: JSON.stringify(stamped),
    },
  });
  return stamped;
}

export async function getSetupTourSummary(
  actor: NidhiPolicyActor,
  branchId: string,
  roleProfiles: readonly TourUserRoleProfile[] = ['superadmin', 'maker', 'checker', 'teller'],
  scope: TourRoleScope = 'role',
): Promise<TourSummaryPayload> {
  const productionFinancialExecution = isProductionFinancialExecutionEnabled();
  const steps = getTourStepsForRole(productionFinancialExecution, roleProfiles, scope);
  const validIds = new Set(steps.map((s) => s.id));
  const persisted = await readPersistedState(actor.tenantId, actor.userId, branchId, validIds, steps[0].id);

  return {
    version: NIDHI_TOUR_VERSION,
    productionFinancialExecution,
    roleProfiles: [...roleProfiles],
    scope,
    persisted,
    totalSteps: steps.length,
    overallCompleted: null,
    overallRequired: null,
    nextRecommendedStepId: null,
  };
}

export async function getSetupTourFullState(
  actor: NidhiPolicyActor,
  branchId: string,
  businessDate?: string,
  roleProfiles: readonly TourUserRoleProfile[] = ['superadmin', 'maker', 'checker', 'teller'],
  scope: TourRoleScope = 'role',
): Promise<TourFullStatePayload> {
  const productionFinancialExecution = isProductionFinancialExecutionEnabled();
  const steps = getTourStepsForRole(productionFinancialExecution, roleProfiles, scope);
  const validIds = new Set(steps.map((s) => s.id));
  const branchActor: NidhiPolicyActor = { ...actor, branchId };
  const branchScope = { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, branchId };

  const [
    persisted,
    profileRow,
    activeBranchCount,
    grants,
    membersCount,
    shareAllotmentsCount,
    activeDepositsCount,
    tellerSessionsCount,
    p1Result,
    p2Result,
    p3Result,
    p4Result,
    p5Result,
  ] = await Promise.all([
    readPersistedState(actor.tenantId, actor.userId, branchId, validIds, steps[0].id),
    prisma.appSetting.findUnique({
      where: { tenantId_key: { tenantId: actor.tenantId, key: COMPANY_PROFILE_KEY } },
      select: { value: true },
    }),
    prisma.branch.count({
      where: { tenantId: actor.tenantId, status: 'active', deletedAt: null },
    }),
    readAuthorityGrantsInTx(prisma, actor.tenantId).catch(() => []),
    prisma.nidhiMemberProfile.count({
      where: { ...branchScope, membershipStatus: 'approved', customer: { ...branchScope, status: 'active', deletedAt: null } },
    }),
    prisma.nidhiShareAllotment.count({ where: branchScope }),
    prisma.nidhiDepositAccount.count({ where: { ...branchScope, status: 'active' } }),
    prisma.nidhiTellerSession.count({ where: branchScope }),
    getPhase1SetupOverview(branchActor, businessDate ?? null).then(
      (data) => ({ ok: true as const, data }),
      () => ({ ok: false as const, data: null }),
    ),
    getPhase2SetupOverview(branchActor, businessDate, branchId).then(
      (data) => ({ ok: true as const, data }),
      () => ({ ok: false as const, data: null }),
    ),
    getPhase3SetupOverview(branchActor, businessDate, branchId).then(
      (data) => ({ ok: true as const, data }),
      () => ({ ok: false as const, data: null }),
    ),
    getPhase4SetupOverview(branchActor, businessDate, branchId).then(
      (data) => ({ ok: true as const, data }),
      () => ({ ok: false as const, data: null }),
    ),
    getPhase5SetupOverview(branchActor, businessDate, branchId).then(
      (data) => ({ ok: true as const, data }),
      () => ({ ok: false as const, data: null }),
    ),
  ]);

  let hasProfileBasics = false;
  if (profileRow?.value) {
    try {
      const parsed = JSON.parse(profileRow.value) as { legalName?: string; registrationNumber?: string };
      hasProfileBasics = Boolean(parsed.legalName?.trim() && parsed.registrationNumber?.trim());
    } catch {
      hasProfileBasics = false;
    }
  }

  const nowMs = Date.now();
  const activeGrants = grants.filter(
    (g) =>
      !g.revokedAt &&
      (!g.expiresAt || Date.parse(g.expiresAt) > nowMs) &&
      (g.branchId === '*' || g.branchId === branchId),
  );
  const makerUsers = new Set(activeGrants.filter((g) => g.role === 'maker').map((g) => g.userId));
  const checkerUsers = new Set(activeGrants.filter((g) => g.role === 'checker').map((g) => g.userId));
  const hasDistinctMakerChecker =
    makerUsers.size > 0 && checkerUsers.size > 0 &&
    Array.from(checkerUsers).some((uid) => !makerUsers.has(uid) || makerUsers.size > 1);

  const p1 = p1Result.data;
  const p2 = p2Result.data;
  const p3 = p3Result.data;
  const p4 = p4Result.data;
  const p5 = p5Result.data;

  const p1Card = (tab: string) => p1?.readiness.cards.find((c) => c.nextAction.sectionTab === tab);
  const p3Card = (tab: string) => p3?.readiness.cards.find((c) => c.sectionTab === tab);

  const visitedSet = new Set(persisted.visitedStepIds);

  const statusMap = new Map<string, { status: TourStepStatus; observed: string | null }>();

  // Stage 0 — Bootstrap
  statusMap.set('boot-dashboard', { status: 'info', observed: null });
  statusMap.set('boot-company-profile', {
    status: hasProfileBasics ? 'completed' : 'pending',
    observed: hasProfileBasics ? 'Configured' : 'Missing registration details',
  });
  statusMap.set('boot-branches', {
    status: activeBranchCount >= 1 ? 'completed' : 'action_required',
    observed: `${activeBranchCount}`,
  });
  statusMap.set('boot-staff-roles', {
    status: hasDistinctMakerChecker ? 'completed' : 'action_required',
    observed: `M:${makerUsers.size} / C:${checkerUsers.size}`,
  });

  // Stage 1 — Phase 1
  statusMap.set('p1-overview', {
    status: p1 ? mapCardStatus(p1.readiness.overallReadiness) : 'action_required',
    observed: p1 ? `${p1.readiness.passedSections}/${p1.readiness.totalSections}` : null,
  });
  for (const [stepId, tab] of [
    ['p1-legal', 'legal'],
    ['p1-applicability', 'applicability'],
    ['p1-financials', 'financials'],
    ['p1-reserve', 'reserve'],
  ] as const) {
    const card = p1Card(tab);
    statusMap.set(stepId, {
      status: card ? mapApprovalEvalStatus(card.evaluationStatus, card.approvalStatus) : 'pending',
      observed: card?.evaluationStatus ?? null,
    });
  }
  statusMap.set('p1-readiness', {
    status: p1 && p1.readiness.passedSections >= p1.readiness.totalSections
      ? 'completed'
      : p1?.readiness.overallReadiness === 'HELD'
        ? 'action_required'
        : 'pending',
    observed: p1 ? `${p1.readiness.passedSections}/${p1.readiness.totalSections}` : null,
  });

  // Stage 2 — Phase 2
  const p2PendingTasks = p2 ? p2.tasks.filter((t) => t.status === 'AWAITING_REVIEW').length : 0;
  const p2Sec05 = p2 ? mapCardStatus(p2.readiness.section05Status) : 'action_required';
  const p2Sec06 = p2?.readiness.section06BankChannelReady
    ? 'completed'
    : p2 ? mapCardStatus(p2.readiness.section06Status) : 'action_required';
  const p2Sec07 = p2?.readiness.section07PolicyReady
    ? 'completed'
    : p2 ? mapCardStatus(p2.readiness.section07Status) : 'action_required';
  const p2AllReady = p2Sec05 === 'completed' && p2Sec06 === 'completed' && p2Sec07 === 'completed';

  statusMap.set('p2-overview', {
    status: p2AllReady ? 'completed' : p2 ? mapCardStatus(p2.readiness.overallReadiness) : 'action_required',
    observed: p2 ? `${[p2Sec05, p2Sec06, p2Sec07].filter((s) => s === 'completed').length}/3` : null,
  });
  statusMap.set('p2-branches-staff', { status: p2Sec05, observed: p2?.readiness.section05Status ?? null });
  statusMap.set('p2-bank-accounting', {
    status: p2Sec06,
    observed: p2 ? (p2.readiness.section06BankChannelReady ? 'BANK_READY' : 'BANK_HELD') : null,
  });
  statusMap.set('p2-membership-shares', { status: p2Sec07, observed: p2?.readiness.section07Status ?? null });
  statusMap.set('p2-tasks-handoff', {
    status: p2AllReady && p2PendingTasks === 0 ? 'completed' : p2PendingTasks > 0 ? 'waiting_review' : 'pending',
    observed: `${p2PendingTasks}`,
  });

  // Stage 3 — Phase 3
  const p3PendingTasks = p3 ? p3.tasks.filter((t) => t.status === 'AWAITING_REVIEW').length : 0;
  statusMap.set('p3-overview', {
    status: p3 ? mapCardStatus(p3.readiness.overallReadiness) : 'action_required',
    observed: p3?.readiness.overallReadiness ?? null,
  });
  statusMap.set('p3-limits', {
    status: mapCardStatus(p3Card('limits')?.status),
    observed: p3Card('limits')?.status ?? null,
  });
  statusMap.set('p3-tax', {
    status: mapCardStatus(p3Card('tax')?.status),
    observed: p3Card('tax')?.status ?? null,
  });
  statusMap.set('p3-closure', {
    status: mapCardStatus(p3Card('closure')?.status),
    observed: p3Card('closure')?.status ?? null,
  });
  const p3DiscStatus = mapCardStatus(p3Card('disclosures')?.status);
  statusMap.set('p3-disclosures-tasks', {
    status: p3DiscStatus === 'completed' && p3PendingTasks === 0
      ? 'completed'
      : p3PendingTasks > 0
        ? 'waiting_review'
        : p3DiscStatus,
    observed: p3Card('disclosures')?.status ?? null,
  });

  // Stage 4 — Phase 4
  const p4Enabled = p4 ? p4.products.filter((p) => p.enabled) : [];
  const p4Ready = p4Enabled.filter((p) => p.originationReady);
  const p4FdRdCount = p4 ? p4.schemeCatalogue.filter((s) => s.product === 'FD' || s.product === 'RD').length : 0;
  const p4LoanCount = p4 ? p4.schemeCatalogue.filter((s) => s.product === 'LENDING').length : 0;

  statusMap.set('p4-readiness', {
    status: p4 && p4Enabled.length > 0 && p4Ready.length === p4Enabled.length ? 'completed' : p4 ? 'action_required' : 'pending',
    observed: p4 ? `${p4Ready.length}/${p4Enabled.length}` : null,
  });
  statusMap.set('p4-catalogue-handoff', {
    status: p4 && p4.schemeCatalogue.length > 0 ? 'completed' : 'pending',
    observed: p4 ? `${p4.schemeCatalogue.length}` : null,
  });
  statusMap.set('p4-deposit-schemes', {
    status: p4FdRdCount > 0 ? 'completed' : 'pending',
    observed: `${p4FdRdCount}`,
  });
  statusMap.set('p4-lending-schemes', {
    status: p4LoanCount > 0 ? 'completed' : 'pending',
    observed: `${p4LoanCount}`,
  });

  // Stage 5 — Phase 5 (Ch 14)
  const p5OpenBlockers = p5 ? p5.blockers.filter((b) => b.status !== 'RESOLVED').length : 0;
  const p5HasManifest = Boolean(p5?.manifests.some((m) => m.status === 'APPROVED_SCOPED'));
  const p5UatCount = p5?.uatRecords.length ?? 0;
  const p5Unknowns = p5?.metrics.pendingIntentsCount ?? 0;

  statusMap.set('p5-readiness-gates', {
    status: p5 && p5.metrics.effectiveGates >= p5.metrics.totalGates
      ? 'completed'
      : p5 ? 'action_required' : 'pending',
    observed: p5 ? `${p5.metrics.effectiveGates}/${p5.metrics.totalGates}` : null,
  });
  statusMap.set('p5-evidence-blockers', {
    status: p5 && p5OpenBlockers === 0 ? 'completed' : p5 ? 'action_required' : 'pending',
    observed: `${p5OpenBlockers}`,
  });
  statusMap.set('p5-release-manifest', {
    status: p5HasManifest ? 'completed' : 'pending',
    observed: p5 ? `${p5.manifests.length}` : null,
  });
  statusMap.set('p5-uat-support', {
    status: p5 && p5UatCount > 0 && p5Unknowns === 0 ? 'completed' : p5Unknowns > 0 ? 'action_required' : 'pending',
    observed: `${p5UatCount}`,
  });

  // Stage 6 — Phase 5 (Ch 15 Operations)
  statusMap.set('ops-members-kyc', {
    status: membersCount > 0 ? 'completed' : 'pending',
    observed: `${membersCount}`,
  });
  statusMap.set('ops-shares', {
    status: shareAllotmentsCount > 0 ? 'completed' : 'pending',
    observed: `${shareAllotmentsCount}`,
  });
  statusMap.set('ops-deposits', {
    status: activeDepositsCount > 0 ? 'completed' : 'pending',
    observed: `${activeDepositsCount}`,
  });
  statusMap.set('ops-lending-collections', { status: 'info', observed: null });
  statusMap.set('ops-teller-accounting', {
    status: tellerSessionsCount > 0 ? 'completed' : 'pending',
    observed: `${tellerSessionsCount}`,
  });
  statusMap.set('ops-verify-sandbox', { status: 'info', observed: null });
  statusMap.set('ops-accounting-audit', { status: 'info', observed: null });

  const progressRows: TourStepProgress[] = steps.map((step) => {
    const resolved = statusMap.get(step.id);
    return {
      id: step.id,
      status: step.informational ? 'info' : (resolved?.status ?? 'pending'),
      visited: visitedSet.has(step.id),
      observedSummary: resolved?.observed ?? null,
    };
  });

  const rollup = computeTourRollup(steps, progressRows);

  return {
    version: NIDHI_TOUR_VERSION,
    productionFinancialExecution,
    roleProfiles: [...roleProfiles],
    scope,
    persisted,
    steps: progressRows,
    stages: rollup.stages,
    overallCompleted: rollup.overallCompleted,
    overallRequired: rollup.overallRequired,
    nextRecommendedStepId: rollup.nextRecommendedStepId,
  };
}

export async function updateSetupTourState(
  actor: NidhiPolicyActor,
  branchId: string,
  patch: TourPatchInput,
  roleProfiles: readonly TourUserRoleProfile[] = ['superadmin', 'maker', 'checker', 'teller'],
): Promise<PersistedTourState> {
  const productionFinancialExecution = isProductionFinancialExecutionEnabled();
  const steps = getTourStepsForRole(productionFinancialExecution, roleProfiles, 'all');
  const validIds = new Set(steps.map((s) => s.id));
  const current = await readPersistedState(actor.tenantId, actor.userId, branchId, validIds, steps[0].id);

  switch (patch.action) {
    case 'start': {
      const targetId = patch.stepId && validIds.has(patch.stepId) ? patch.stepId : current.currentStepId;
      const visited = Array.from(new Set([...current.visitedStepIds, targetId]));
      return writePersistedState(actor.tenantId, actor.userId, branchId, {
        ...current,
        active: true,
        minimized: false,
        currentStepId: targetId,
        visitedStepIds: visited,
      });
    }
    case 'visit': {
      if (!validIds.has(patch.stepId)) return current;
      const visited = Array.from(new Set([...current.visitedStepIds, patch.stepId]));
      return writePersistedState(actor.tenantId, actor.userId, branchId, {
        ...current,
        currentStepId: patch.stepId,
        visitedStepIds: visited,
      });
    }
    case 'minimize': {
      return writePersistedState(actor.tenantId, actor.userId, branchId, {
        ...current,
        minimized: patch.minimized,
      });
    }
    case 'dismiss': {
      return writePersistedState(actor.tenantId, actor.userId, branchId, {
        ...current,
        active: false,
        minimized: false,
      });
    }
    case 'dismiss_banner': {
      return writePersistedState(actor.tenantId, actor.userId, branchId, {
        ...current,
        dismissedBanner: true,
      });
    }
    case 'reset': {
      return writePersistedState(actor.tenantId, actor.userId, branchId, {
        ...createDefaultPersistedTourState(steps[0].id),
        active: true,
        visitedStepIds: [steps[0].id],
      });
    }
  }
}
