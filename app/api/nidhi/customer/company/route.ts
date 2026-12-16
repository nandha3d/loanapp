import { z } from 'zod';
import { approveNidhiBranchAuthority } from '@/lib/nidhi/branchAuthority';
import { fail, ok } from '@/lib/api/v1-envelope';
import { buildSandboxLedgerMatrixSummary, createSandboxBranch } from '@/lib/nidhi/activation';
import { nidhiEvidenceHash, nidhiMoney, nidhiReference } from '@/lib/nidhi/approvalIntent';
import { getNidhiCompanyAdminWorkspace, updateNidhiCompanyProfile } from '@/lib/nidhi/customerAdmin';
import { assertNidhiCustomerMutationAllowed, getNidhiCustomerWorkspace } from '@/lib/nidhi/customerWorkspace';
import { getNidhiCustomerProfile } from '@/lib/nidhi/edition';
import { companyLegalRevisionSchema } from '@/lib/nidhi/orgGovernance';
import {
  activatePlannedBranch,
  approveBranchClosure,
  approveBranchControlLimits,
  approveCompanyLegalRevision,
  approveOperatingStatusChange,
  postInterbranchTransfer,
  proposeBranchControlLimits,
  proposeCompanyLegalRevision,
  proposeOperatingStatusChange,
  proposePlannedBranch,
  requestBranchClosure,
} from '@/lib/nidhi/orgLifecycle';
import { markWorkflowExecuted, resolveDecisionIdForOperation, resolveServerEvidenceHash } from '@/lib/nidhi/workflowOrchestrator';

const commandSchema = z.discriminatedUnion('command', [
  z.object({
    command: z.literal('updateCompanyProfile'),
    legalName: z.string().trim().min(2).max(120),
    registrationNumber: z.string().trim().max(80).optional(),
    address: z.string().trim().max(240).optional(),
    supportEmail: z.string().trim().email().or(z.literal('')).optional(),
    supportPhone: z.string().trim().max(24).optional(),
    timezone: z.string().trim().min(2).max(60).optional(),
    fiscalYearStartMonth: z.number().int().min(1).max(12),
  }).strict(),
  z.object({
    command: z.literal('createBranch'),
    name: z.string().trim().min(2).max(80),
    code: z.string().trim().regex(/^[A-Za-z0-9_-]{2,16}$/),
  }).strict(),
  z.object({
    command: z.literal('proposeLegalRevision'),
    revision: companyLegalRevisionSchema,
  }).strict(),
  z.object({
    command: z.literal('approveLegalRevision'),
    approvalId: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('proposeOperatingStatus'),
    nextStatus: z.enum(['DRAFT', 'SANDBOX', 'ACTIVE_SANDBOX_SIM', 'RESTRICTED_SERVICING_ONLY', 'SUSPENDED']),
    effectiveDate: z.iso.date(),
    evidenceHash: nidhiEvidenceHash.optional(),
    evidenceArtifactId: nidhiReference.optional(),
    reason: z.string().trim().min(3).max(300),
  }).strict(),
  z.object({
    command: z.literal('approveOperatingStatus'),
    approvalId: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('proposePlannedBranch'),
    name: z.string().trim().min(2).max(80),
    code: z.string().trim().regex(/^[A-Za-z0-9_-]{2,16}$/),
    state: z.string().trim().min(2).max(80),
    district: z.string().trim().min(2).max(80),
    address: z.string().trim().min(5).max(240),
    evidenceHash: nidhiEvidenceHash.optional(),
    evidenceArtifactId: nidhiReference.optional(),
  }).strict(),
  z.object({
    command: z.literal('activatePlannedBranch'),
    branchId: nidhiReference,
    profitableThreeYears: z.boolean(),
    filingsCurrent: z.boolean(),
    hasPermission: z.boolean(),
    evidenceHash: nidhiEvidenceHash.optional(),
    evidenceArtifactId: nidhiReference.optional(),
  }).strict(),
  z.object({
    command: z.literal('requestBranchClosure'),
    branchId: nidhiReference,
    targetBranchId: nidhiReference,
    settlementPlan: z.string().trim().min(5).max(500),
    recoveryPlan: z.string().trim().min(5).max(500),
    evidenceHash: nidhiEvidenceHash.optional(),
    evidenceArtifactId: nidhiReference.optional(),
  }).strict(),
  z.object({
    command: z.literal('approveBranchClosure'),
    approvalId: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('proposeBranchLimits'),
    branchId: nidhiReference,
    effectiveFrom: z.iso.date(),
    maxMakerAmount: nidhiMoney,
    maxCashAmount: nidhiMoney,
    reason: z.string().trim().min(3).max(300),
  }).strict(),
  z.object({
    command: z.literal('approveBranchLimits'),
    approvalId: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('approveBranchAuthority'),
    approvalId: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('postInterbranchTransferOut'),
    counterpartyBranchId: nidhiReference,
    sourceRef: nidhiReference,
    sequence: z.number().int().min(1).max(10000),
    businessDate: z.iso.date(),
    amount: nidhiMoney,
    decisionId: nidhiReference.optional(),
    workflowRequestId: nidhiReference.optional(),
  }).strict(),
  z.object({
    command: z.literal('acknowledgeInterbranchTransferIn'),
    counterpartyBranchId: nidhiReference,
    sourceRef: nidhiReference,
    sequence: z.number().int().min(1).max(10000),
    businessDate: z.iso.date(),
    amount: nidhiMoney,
    decisionId: nidhiReference.optional(),
    workflowRequestId: nidhiReference.optional(),
  }).strict(),
]);

function withNoStore(res: Response) {
  res.headers.set('Cache-Control', 'private, no-store');
  return res;
}

export async function GET(request: Request) {
  const result = await getNidhiCustomerWorkspace(request.headers.get('x-branch-id') ?? undefined);
  if (result.status === 'unavailable') return withNoStore(fail('NIDHI_ROUTE_DISABLED', 404));
  if (result.status === 'denied') return withNoStore(fail('NIDHI_SCOPE_DENIED', 403));
  if (!result.workspace.capabilities.adminCompany || result.staff.role !== 'superadmin') return withNoStore(fail('NIDHI_STAFF_ADMIN_FORBIDDEN', 403));

  const data = await getNidhiCompanyAdminWorkspace(result.staff);
  return withNoStore(ok(data));
}

export async function POST(request: Request) {
  const profile = getNidhiCustomerProfile();
  if (!profile) return withNoStore(fail('NIDHI_ROUTE_DISABLED', 404));
  if (
    request.headers.get('origin') !== profile.origin ||
    request.headers.get('content-type')?.split(';')[0] !== 'application/json'
  ) {
    return withNoStore(fail('NIDHI_POLICY_ORIGIN_DENIED', 403));
  }

  const result = await getNidhiCustomerWorkspace(request.headers.get('x-branch-id') ?? undefined);
  if (result.status === 'unavailable') return withNoStore(fail('NIDHI_ROUTE_DISABLED', 404));
  if (result.status === 'denied') return withNoStore(fail('NIDHI_SCOPE_DENIED', 403));
  if (!result.workspace.capabilities.adminCompany || result.staff.role !== 'superadmin') return withNoStore(fail('NIDHI_STAFF_ADMIN_FORBIDDEN', 403));

  const parsed = commandSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return withNoStore(fail('NIDHI_COMPANY_COMMAND_INVALID', 400));
  try {
    await assertNidhiCustomerMutationAllowed(result, parsed.data.command);
  } catch {
    return withNoStore(fail('NIDHI_DEMO_READ_ONLY', 403));
  }

  try {
    const input = parsed.data;
    if (input.command === 'updateCompanyProfile') {
      return withNoStore(ok(await updateNidhiCompanyProfile(result.staff, input)));
    }
    if (input.command === 'createBranch') {
      return withNoStore(ok(await createSandboxBranch(result.staff, { name: input.name, code: input.code })));
    }
    if (input.command === 'proposeLegalRevision') {
      return withNoStore(ok(await proposeCompanyLegalRevision(result.staff, input.revision)));
    }
    if (input.command === 'approveLegalRevision') {
      return withNoStore(ok(await approveCompanyLegalRevision(result.staff, input.approvalId)));
    }
    if (input.command === 'proposeOperatingStatus') {
      const evidenceHash = await resolveServerEvidenceHash(result.staff, {
        evidenceHash: input.evidenceHash,
        evidenceArtifactId: input.evidenceArtifactId,
        fallbackPayload: { nextStatus: input.nextStatus, effectiveDate: input.effectiveDate, reason: input.reason },
      });
      return withNoStore(ok(await proposeOperatingStatusChange(result.staff, { ...input, evidenceHash })));
    }
    if (input.command === 'approveOperatingStatus') {
      return withNoStore(ok(await approveOperatingStatusChange(result.staff, input.approvalId)));
    }
    if (input.command === 'proposePlannedBranch') {
      const evidenceHash = await resolveServerEvidenceHash(result.staff, {
        evidenceHash: input.evidenceHash,
        evidenceArtifactId: input.evidenceArtifactId,
        fallbackPayload: { name: input.name, code: input.code, state: input.state, district: input.district },
      });
      return withNoStore(ok(await proposePlannedBranch(result.staff, { ...input, evidenceHash })));
    }
    if (input.command === 'activatePlannedBranch') {
      const evidenceHash = await resolveServerEvidenceHash(result.staff, {
        evidenceHash: input.evidenceHash,
        evidenceArtifactId: input.evidenceArtifactId,
        fallbackPayload: { branchId: input.branchId },
      });
      return withNoStore(ok(await activatePlannedBranch(result.staff, input.branchId, { ...input, evidenceHash })));
    }
    if (input.command === 'requestBranchClosure') {
      const evidenceHash = await resolveServerEvidenceHash(result.staff, {
        evidenceHash: input.evidenceHash,
        evidenceArtifactId: input.evidenceArtifactId,
        fallbackPayload: { branchId: input.branchId, targetBranchId: input.targetBranchId },
      });
      return withNoStore(ok(await requestBranchClosure(result.staff, input.branchId, { ...input, evidenceHash })));
    }
    if (input.command === 'approveBranchClosure') {
      return withNoStore(ok(await approveBranchClosure(result.staff, input.approvalId)));
    }
    if (input.command === 'proposeBranchLimits') {
      return withNoStore(ok(await proposeBranchControlLimits(result.staff, input)));
    }
    if (input.command === 'approveBranchLimits') {
      return withNoStore(ok(await approveBranchControlLimits(result.staff, input.approvalId)));
    }
    if (input.command === 'approveBranchAuthority') {
      return withNoStore(ok(await approveNidhiBranchAuthority(result.staff, input.approvalId)));
    }
    const decisionId = await resolveDecisionIdForOperation(result.staff, {
      decisionId: input.decisionId,
      workflowRequestId: input.workflowRequestId,
      operationKind: 'bankSplitSettle',
    });
    const { matrix } = buildSandboxLedgerMatrixSummary();
    const xfer = await postInterbranchTransfer(result.staff, matrix, {
      direction: input.command === 'postInterbranchTransferOut' ? 'out' : 'in',
      counterpartyBranchId: input.counterpartyBranchId,
      sourceRef: input.sourceRef,
      sequence: input.sequence,
      businessDate: input.businessDate,
      amount: input.amount,
      decisionId,
    });
    await markWorkflowExecuted(result.staff, {
      requestId: input.workflowRequestId,
      policyDecisionId: decisionId,
    });
    return withNoStore(ok(xfer));
  } catch (err) {
    const code = err instanceof Error ? err.message : 'NIDHI_COMPANY_COMMAND_FAILED';
    const status = code.endsWith('_NOT_FOUND') ? 404
      : code === 'NIDHI_BRANCH_AUTHORITY_APPROVAL_REQUIRED' ? 409 : code.startsWith('NIDHI_') ? 400 : 500;
    return withNoStore(fail(code, status));
  }
}
