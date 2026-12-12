import { z } from 'zod';
import { fail, ok } from '@/lib/api/v1-envelope';
import prisma from '@/lib/db';
import { reverseNidhiSandboxEventInTx, runNidhiLedgerTransaction } from '@/lib/accounting/nidhiLedger';
import { buildSandboxLedgerMatrixSummary } from '@/lib/nidhi/activation';
import { nidhiEvidenceHash, nidhiMoney, nidhiReference } from '@/lib/nidhi/approvalIntent';
import { getNidhiCustomerDepositsData, quoteNidhiCustomerDeposit } from '@/lib/nidhi/customerDeposits';
import { assertNidhiCustomerMutationAllowed, getNidhiCustomerWorkspace } from '@/lib/nidhi/customerWorkspace';
import {
  applyNidhiDepositAccount,
  approveNidhiDepositAccount,
  fundNidhiFixedDeposit,
} from '@/lib/nidhi/deposits/accounts';
import {
  accrualCorrectionInputSchema,
  executeNidhiAccrualCorrection,
  quoteNidhiAccrualCorrection,
} from '@/lib/nidhi/deposits/accrualCorrections';
import {
  issueOrReprintFdCertificate,
  placeFdLien,
  rejectNidhiSettlement,
  releaseFdLien,
  substituteFdLienCollateral,
} from '@/lib/nidhi/deposits/fdLifecycle';
import {
  fdLienOperationSchema,
  loanSchemeInputSchema,
  rdRescheduleSchema,
  rejectSettlementSchema,
} from '@/lib/nidhi/deposits/productLifecycleRules';
import { listNidhiMaturities, nidhiMaturityFilters } from '@/lib/nidhi/deposits/maturities';
import {
  creditSavingsInterest,
  freezeOrCloseSavingsAccount,
  openSavingsAccount,
  postSavingsDeposit,
  withdrawSavings,
} from '@/lib/nidhi/deposits/savingsAccount';
import {
  approveNidhiDepositLimits, approveNidhiDepositProduct,
  approveDepositProductRetirement,
  depositLimitsInputSchema, depositProductVersionInputSchema,
  proposeNidhiDepositLimits, proposeNidhiDepositProduct,
  proposeDepositProductRetirement,
} from '@/lib/nidhi/deposits/products';
import {
  approveRdReschedule,
  getRdScheduleStatus,
  postNidhiRecurringReceipt,
  proposeRdReschedule,
  quoteNidhiRecurringReceipt,
} from '@/lib/nidhi/deposits/recurring';
import {
  approveLoanSchemeRetirement,
  approveNidhiLoanScheme,
  proposeLoanSchemeRetirement,
  proposeNidhiLoanScheme,
} from '@/lib/nidhi/loanSchemes';
import {
  executeNidhiDepositRenewal,
  executeNidhiSettlement,
  quoteNidhiSettlement,
  settlementTypeSchema,
  settleNidhiMaturityPayout,
  settleNidhiUnclaimedMaturity,
} from '@/lib/nidhi/deposits/settlement';
import { deceasedClaimSpecialRuleSchema } from '@/lib/nidhi/membership/shareClaimsRules';
import { depositKind, depositMonths, depositRate, depositTerms } from '@/lib/nidhi/deposits/terms';
import { approvedRequestKey, markWorkflowExecuted, resolveDecisionIdForOperation, resolveServerEvidenceHash } from '@/lib/nidhi/workflowOrchestrator';
import { getNidhiCustomerProfile } from '@/lib/nidhi/edition';

const commandSchema = z.discriminatedUnion('command', [
  z.object({ command: z.literal('proposeDepositLimits'), limits: depositLimitsInputSchema }).strict(),
  z.object({ command: z.literal('approveDepositLimits'), limitsId: nidhiReference, decisionId: nidhiReference.optional(), workflowRequestId: nidhiReference.optional() }).strict(),
  z.object({ command: z.literal('proposeDepositProduct'), version: depositProductVersionInputSchema }).strict(),
  z.object({ command: z.literal('publishDepositProduct'), versionId: nidhiReference, decisionId: nidhiReference.optional(), workflowRequestId: nidhiReference.optional() }).strict(),
  z.object({
    command: z.literal('draftProductFromVersion'),
    sourceVersionId: nidhiReference,
    code: nidhiReference,
    versionCode: nidhiReference,
    effectiveFrom: z.iso.date(),
    effectiveTo: z.iso.date(),
    rates: z.array(depositRate).min(1).max(64),
    evidenceHash: nidhiEvidenceHash.optional(),
    evidenceArtifactId: nidhiReference.optional(),
  }).strict(),
  z.object({
    command: z.literal('quoteDeposit'),
    productCode: nidhiReference,
    openedOn: z.iso.date(),
    tenureMonths: depositMonths,
    amount: nidhiMoney,
  }).strict(),
  z.object({
    command: z.literal('applyDeposit'),
    requestKey: nidhiReference,
    memberId: nidhiReference,
    productCode: nidhiReference,
    openedOn: z.iso.date(),
    amount: nidhiMoney,
    tenureMonths: depositMonths,
    quoteHash: nidhiEvidenceHash,
    evidenceHash: nidhiEvidenceHash.optional(),
    evidenceArtifactId: nidhiReference.optional(),
  }).strict(),
  z.object({
    command: z.literal('approveDeposit'),
    accountId: nidhiReference,
    decisionId: nidhiReference.optional(),
    workflowRequestId: nidhiReference.optional(),
  }).strict(),
  z.object({
    command: z.literal('fundFixedDeposit'),
    accountId: nidhiReference,
    decisionId: nidhiReference.optional(),
    workflowRequestId: nidhiReference.optional(),
    settlementLineId: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('quoteRdReceipt'),
    accountId: nidhiReference,
    requestKey: nidhiReference,
    valueDate: z.iso.date(),
    amount: nidhiMoney,
  }).strict(),
  z.object({
    command: z.literal('postRdReceipt'),
    accountId: nidhiReference,
    requestKey: nidhiReference.optional(),
    valueDate: z.iso.date(),
    amount: nidhiMoney,
    decisionId: nidhiReference.optional(),
    workflowRequestId: nidhiReference.optional(),
  }).strict(),
  z.object({
    command: z.literal('reverseDepositContribution'),
    originalEventId: z.string().min(1).max(191),
    sourceRef: nidhiReference,
    businessDate: z.iso.date(),
    decisionId: nidhiReference.optional(),
    workflowRequestId: nidhiReference.optional(),
  }).strict(),
  z.object({
    command: z.literal('quoteAccrualCorrection'),
    input: accrualCorrectionInputSchema,
  }).strict(),
  z.object({
    command: z.literal('executeAccrualCorrection'),
    input: accrualCorrectionInputSchema,
    expectedQuoteHash: nidhiEvidenceHash,
    correctionDecisionId: nidhiReference.optional(),
    receiptDecisionId: nidhiReference.optional(),
    reversalDecisionId: nidhiReference.optional(),
    adjustmentDecisionId: nidhiReference.optional(),
    workflowRequestId: nidhiReference.optional(),
  }).strict(),
  z.object({
    command: z.literal('quoteSettlement'),
    accountId: nidhiReference,
    requestKey: nidhiReference,
    settlementType: settlementTypeSchema,
    requestedDate: z.iso.date(),
    businessDate: z.iso.date(),
    evidenceHash: nidhiEvidenceHash.optional(),
    evidenceArtifactId: nidhiReference.optional(),
    policyVersionId: nidhiReference,
    claimantName: z.string().trim().min(2).max(191).optional(),
    claimantRelation: z.string().trim().min(2).max(64).optional(),
    legalApprovalRef: nidhiReference.optional(),
    specialInterestRule: deceasedClaimSpecialRuleSchema.optional(),
  }).strict(),
  z.object({
    command: z.literal('executeSettlement'),
    settlementId: nidhiReference,
    expectedQuoteHash: nidhiEvidenceHash,
    businessDate: z.iso.date(),
    decisionId: nidhiReference.optional(),
    approvalDecisionId: nidhiReference.optional(),
    workflowRequestId: nidhiReference.optional(),
    unclaimed: z.boolean().optional(),
    unclaimedDecisionId: nidhiReference.optional(),
  }).strict(),
  z.object({
    command: z.literal('settleMaturityPayout'),
    settlementId: nidhiReference,
    businessDate: z.iso.date(),
    decisionId: nidhiReference.optional(),
    workflowRequestId: nidhiReference.optional(),
    settlementLineId: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('settleUnclaimedMaturity'),
    settlementId: nidhiReference,
    businessDate: z.iso.date(),
    decisionId: nidhiReference.optional(),
    workflowRequestId: nidhiReference.optional(),
    settlementLineId: nidhiReference,
    claimantEvidenceHash: nidhiEvidenceHash.optional(),
    evidenceArtifactId: nidhiReference.optional(),
    claimantDecisionId: nidhiReference.optional(),
  }).strict(),
  z.object({
    command: z.literal('renewDeposit'),
    settlementId: nidhiReference,
    expectedQuoteHash: nidhiEvidenceHash,
    businessDate: z.iso.date(),
    newProductCode: nidhiReference,
    tenureMonths: depositMonths,
    newEvidenceHash: nidhiEvidenceHash.optional(),
    evidenceArtifactId: nidhiReference.optional(),
    liabilityDecisionId: nidhiReference.optional(),
    approvalDecisionId: nidhiReference.optional(),
    renewalDecisionId: nidhiReference.optional(),
    workflowRequestId: nidhiReference.optional(),
  }).strict(),
  z.object({
    command: z.literal('listMaturities'),
    asOf: z.iso.date(),
    through: z.iso.date(),
    kind: depositKind.optional(),
    query: z.string().trim().max(100).optional(),
    cursor: nidhiMaturityFilters.shape.cursor.optional(),
  }).strict(),
  z.object({
    command: z.literal('proposeDepositProductRetirement'),
    versionId: nidhiReference,
    effectiveFrom: z.iso.date(),
    reason: z.string().trim().min(3).max(255),
    evidenceHash: nidhiEvidenceHash.optional(),
    evidenceArtifactId: nidhiReference.optional(),
  }).strict(),
  z.object({
    command: z.literal('approveDepositProductRetirement'),
    approvalId: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('proposeLoanScheme'),
    scheme: loanSchemeInputSchema,
  }).strict(),
  z.object({
    command: z.literal('approveLoanScheme'),
    approvalId: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('proposeLoanSchemeRetirement'),
    schemeId: nidhiReference,
    reason: z.string().trim().min(3).max(255),
    evidenceHash: nidhiEvidenceHash.optional(),
    evidenceArtifactId: nidhiReference.optional(),
  }).strict(),
  z.object({
    command: z.literal('approveLoanSchemeRetirement'),
    approvalId: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('issueOrReprintFdCertificate'),
    accountId: nidhiReference,
    mode: z.enum(['ISSUE', 'REPRINT', 'AMEND']).default('ISSUE'),
    amendmentReason: z.string().trim().min(3).max(255).optional(),
  }).strict(),
  z.object({
    command: z.literal('placeFdLien'),
    ...fdLienOperationSchema.shape,
  }).strict(),
  z.object({
    command: z.literal('releaseFdLien'),
    accountId: nidhiReference,
    referenceId: nidhiReference,
    reason: z.string().trim().min(3).max(255),
    substitutionRef: nidhiReference.optional(),
  }).strict(),
  z.object({
    command: z.literal('substituteFdLien'),
    fromAccountId: nidhiReference,
    toAccountId: nidhiReference,
    referenceId: nidhiReference,
    reason: z.string().trim().min(3).max(255),
    evidenceHash: nidhiEvidenceHash.optional(),
    evidenceArtifactId: nidhiReference.optional(),
  }).strict(),
  z.object({
    command: z.literal('rejectSettlement'),
    ...rejectSettlementSchema.shape,
  }).strict(),
  z.object({
    command: z.literal('getRdScheduleStatus'),
    accountId: nidhiReference,
    businessDate: z.iso.date(),
    graceDays: z.number().int().min(0).max(60).optional(),
    lateFeeRatePct: z.string().regex(/^(0|[1-9]\d{0,2})(\.\d{1,6})?$/).optional(),
  }).strict(),
  z.object({
    command: z.literal('proposeRdReschedule'),
    ...rdRescheduleSchema.shape,
  }).strict(),
  z.object({
    command: z.literal('approveRdReschedule'),
    approvalId: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('openSavingsAccount'),
    memberProfileId: nidhiReference,
    accountNumber: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{3,40}$/),
    productCode: z.string().trim().min(2).max(40).default('SAV-STD'),
    initialDeposit: nidhiMoney.default('0.00'),
    chequeFacilityRequested: z.boolean().default(false),
  }).strict(),
  z.object({
    command: z.literal('postSavingsDeposit'),
    accountNumber: z.string().trim().min(3).max(40),
    amount: nidhiMoney,
    mode: z.enum(['CASH', 'BANK_TRANSFER', 'CHEQUE']).default('CASH'),
    cleared: z.boolean().default(true),
  }).strict(),
  z.object({
    command: z.literal('withdrawSavings'),
    accountNumber: z.string().trim().min(3).max(40),
    amount: nidhiMoney,
    cashLimit: nidhiMoney.optional(),
    mode: z.enum(['CASH', 'BANK_TRANSFER']).default('CASH'),
  }).strict(),
  z.object({
    command: z.literal('creditSavingsInterest'),
    accountNumber: z.string().trim().min(3).max(40),
    businessDate: z.iso.date(),
    qualifyingCap: nidhiMoney,
    annualRatePct: nidhiMoney,
    days: z.number().int().positive().max(366),
  }).strict(),
  z.object({
    command: z.literal('freezeOrCloseSavingsAccount'),
    accountNumber: z.string().trim().min(3).max(40),
    action: z.enum(['FREEZE', 'UNFREEZE', 'CLOSE']),
    reason: z.string().trim().min(3).max(255),
    scope: z.enum(['DEBIT_ONLY', 'FULL']).optional(),
    evidenceHash: nidhiEvidenceHash.optional(),
  }).strict(),
]);

const READ_COMMANDS = new Set(['quoteDeposit', 'listMaturities', 'getRdScheduleStatus']);
const MAKER_COMMANDS = new Set([
  'applyDeposit', 'quoteRdReceipt', 'quoteAccrualCorrection', 'quoteSettlement',
  'proposeDepositLimits', 'proposeDepositProduct', 'draftProductFromVersion',
  'proposeDepositProductRetirement', 'proposeLoanScheme', 'proposeLoanSchemeRetirement',
  'proposeRdReschedule', 'openSavingsAccount', 'postSavingsDeposit',
]);

function withNoStore(res: Response) {
  res.headers.set('Cache-Control', 'private, no-store');
  return res;
}

export async function GET(request: Request) {
  const result = await getNidhiCustomerWorkspace(request.headers.get('x-branch-id') ?? undefined);
  if (result.status === 'unavailable') return withNoStore(fail('NIDHI_ROUTE_DISABLED', 404));
  if (result.status === 'denied') return withNoStore(fail('NIDHI_SCOPE_DENIED', 403));

  return withNoStore(ok(await getNidhiCustomerDepositsData(result.staff)));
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

  const parsed = commandSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return withNoStore(fail('NIDHI_DEPOSIT_COMMAND_INVALID', 400));
  try {
    await assertNidhiCustomerMutationAllowed(result, parsed.data.command);
  } catch {
    return withNoStore(fail('NIDHI_DEMO_READ_ONLY', 403));
  }

  const input = parsed.data;
  const reviewer = result.workspace.financialAuthority.reviewer;
  if (!READ_COMMANDS.has(input.command)) {
    const required = MAKER_COMMANDS.has(input.command) ? 'maker' : 'checker';
    if (reviewer !== required) {
      return withNoStore(fail(required === 'maker' ? 'NIDHI_MAKER_AUTHORITY_REQUIRED' : 'NIDHI_CHECKER_AUTHORITY_REQUIRED', 403));
    }
  }

  try {
    const actor = result.staff;
    const { matrix } = buildSandboxLedgerMatrixSummary();

    if (input.command === 'approveDepositLimits') {
      const decisionId = await resolveDecisionIdForOperation(actor, {
        decisionId: input.decisionId,
        workflowRequestId: input.workflowRequestId,
        operationKind: 'approveDepositLimits',
        subjectRef: input.limitsId,
      });
      const record = await approveNidhiDepositLimits(actor, input.limitsId, decisionId);
      await markWorkflowExecuted(actor, {
        requestId: input.workflowRequestId,
        policyDecisionId: decisionId,
        operationKind: 'approveDepositLimits',
        subjectRef: input.limitsId,
      });
      return withNoStore(ok({ id: record.id, approvedAt: record.approvedAt }));
    }
    if (input.command === 'proposeDepositLimits') {
      const record = await proposeNidhiDepositLimits(actor, input.limits);
      return withNoStore(ok({ id: record.id, approvedAt: record.approvedAt }));
    }
    if (input.command === 'publishDepositProduct') {
      const decisionId = await resolveDecisionIdForOperation(actor, {
        decisionId: input.decisionId,
        workflowRequestId: input.workflowRequestId,
        operationKind: 'publishDepositProduct',
        subjectRef: input.versionId,
      });
      const record = await approveNidhiDepositProduct(actor, input.versionId, decisionId);
      await markWorkflowExecuted(actor, {
        requestId: input.workflowRequestId,
        policyDecisionId: decisionId,
        operationKind: 'publishDepositProduct',
        subjectRef: input.versionId,
      });
      return withNoStore(ok({ id: record.id, versionCode: record.versionCode, approvedAt: record.approvedAt }));
    }
    if (input.command === 'proposeDepositProduct') {
      const record = await proposeNidhiDepositProduct(actor, input.version);
      return withNoStore(ok({ id: record.id, versionCode: record.versionCode, approvedAt: record.approvedAt }));
    }
    if (input.command === 'draftProductFromVersion') {
      const template = await prisma.nidhiDepositProductVersion.findFirst({
        where: { id: input.sourceVersionId, tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId, approvedAt: { not: null } },
        include: { product: { select: { kind: true } } },
      });
      if (!template) return withNoStore(fail('NIDHI_DEPOSIT_PRODUCT_NOT_FOUND', 404));
      const terms = depositTerms.parse(template.terms);
      if (terms.rateBands.length !== input.rates.length) {
        return withNoStore(fail('NIDHI_DEPOSIT_RATE_BAND_INCOMPLETE', 400));
      }
      const evidenceHash = await resolveServerEvidenceHash(actor, {
        evidenceHash: input.evidenceHash,
        evidenceArtifactId: input.evidenceArtifactId,
        fallbackPayload: { code: input.code, versionCode: input.versionCode, effectiveFrom: input.effectiveFrom, effectiveTo: input.effectiveTo, rates: input.rates },
      });
      const record = await proposeNidhiDepositProduct(actor, {
        code: input.code, versionCode: input.versionCode, kind: depositKind.parse(template.product.kind),
        effectiveFrom: input.effectiveFrom, effectiveTo: input.effectiveTo, evidenceHash,
        terms: { ...terms, rateBands: terms.rateBands.map((band, index) => ({ ...band, annualRate: input.rates[index] })) },
      });
      return withNoStore(ok({ id: record.id, versionCode: record.versionCode, approvedAt: record.approvedAt }));
    }
    if (input.command === 'quoteDeposit') {
      const { command: _cmd, ...rest } = input;
      void _cmd;
      return withNoStore(ok(await quoteNidhiCustomerDeposit(actor, rest)));
    }
    if (input.command === 'listMaturities') {
      return withNoStore(ok(await listNidhiMaturities(actor, {
        asOf: input.asOf,
        through: input.through,
        kind: input.kind,
        query: input.query ?? '',
        cursor: input.cursor ?? null,
        limit: 50,
      })));
    }
    if (input.command === 'applyDeposit') {
      const { command: _cmd, evidenceArtifactId, evidenceHash: rawHash, ...rest } = input;
      void _cmd;
      const evidenceHash = await resolveServerEvidenceHash(actor, {
        evidenceHash: rawHash,
        evidenceArtifactId,
        fallbackPayload: rest,
      });
      const created = await applyNidhiDepositAccount(actor, { ...rest, evidenceHash });
      return withNoStore(ok({
        id: created.id,
        accountNumber: created.accountNumber,
        kind: created.kind,
        status: created.status,
        maturityDate: created.maturityDate.toISOString().slice(0, 10),
      }));
    }
    if (input.command === 'approveDeposit') {
      const decisionId = await resolveDecisionIdForOperation(actor, {
        decisionId: input.decisionId,
        workflowRequestId: input.workflowRequestId,
        operationKind: 'openDeposit',
        subjectRef: input.accountId,
      });
      const approved = await approveNidhiDepositAccount(actor, input.accountId, decisionId);
      await markWorkflowExecuted(actor, {
        requestId: input.workflowRequestId,
        policyDecisionId: decisionId,
        operationKind: 'openDeposit',
        subjectRef: input.accountId,
      });
      return withNoStore(ok({ id: approved.id, status: approved.status }));
    }
    if (input.command === 'fundFixedDeposit') {
      const decisionId = await resolveDecisionIdForOperation(actor, {
        decisionId: input.decisionId,
        workflowRequestId: input.workflowRequestId,
        operationKind: 'fundFixedDeposit',
        subjectRef: input.accountId,
      });
      const contribution = await fundNidhiFixedDeposit(actor, matrix, input.accountId, decisionId, input.settlementLineId);
      await markWorkflowExecuted(actor, {
        requestId: input.workflowRequestId,
        policyDecisionId: decisionId,
        operationKind: 'fundFixedDeposit',
        subjectRef: input.accountId,
        financialEventId: contribution.eventId,
      });
      return withNoStore(ok({ id: contribution.id, eventId: contribution.eventId }));
    }
    if (input.command === 'quoteRdReceipt') {
      const { command: _cmd, ...rest } = input;
      void _cmd;
      return withNoStore(ok(await quoteNidhiRecurringReceipt(actor, { ...rest, mode: 'BRANCH_CASH' })));
    }
    if (input.command === 'postRdReceipt') {
      const { command: _cmd, decisionId: rawDecisionId, workflowRequestId, ...rest } = input;
      void _cmd;
      const decisionId = await resolveDecisionIdForOperation(actor, {
        decisionId: rawDecisionId,
        workflowRequestId,
        operationKind: 'postRdReceipt',
        subjectRef: rest.accountId,
        expectedTarget: { requestKey: rest.requestKey, valueDate: rest.valueDate },
      });
      const requestKey = await approvedRequestKey(actor, decisionId, rest.requestKey);
      const contribution = await postNidhiRecurringReceipt(actor, matrix, { ...rest, requestKey, mode: 'BRANCH_CASH' }, decisionId);
      await markWorkflowExecuted(actor, {
        requestId: workflowRequestId,
        policyDecisionId: decisionId,
        operationKind: 'postRdReceipt',
        subjectRef: rest.accountId,
        financialEventId: contribution.eventId,
      });
      return withNoStore(ok({ id: contribution.id, eventId: contribution.eventId }));
    }
    if (input.command === 'reverseDepositContribution') {
      const decisionId = await resolveDecisionIdForOperation(actor, {
        decisionId: input.decisionId,
        workflowRequestId: input.workflowRequestId,
        operationKind: 'reverseEvent',
        expectedTarget: { originalEventId: input.originalEventId },
      });
      const reversed = await runNidhiLedgerTransaction((tx) =>
        reverseNidhiSandboxEventInTx(tx, actor, {
          sourceRef: input.sourceRef,
          sequence: 1,
          businessDate: input.businessDate,
          decisionId,
          originalId: input.originalEventId,
        }),
      );
      await markWorkflowExecuted(actor, {
        requestId: input.workflowRequestId,
        policyDecisionId: decisionId,
        operationKind: 'reverseEvent',
        subjectRef: input.originalEventId,
        financialEventId: reversed.event.id,
      });
      return withNoStore(ok({ eventId: reversed.event.id, replayed: reversed.replayed }));
    }
    if (input.command === 'quoteAccrualCorrection') {
      return withNoStore(ok(await quoteNidhiAccrualCorrection(actor, input.input)));
    }
    if (input.command === 'executeAccrualCorrection') {
      const { input: corrInput, workflowRequestId, ...decisions } = input;
      const correctionDecisionId = await resolveDecisionIdForOperation(actor, {
        decisionId: decisions.correctionDecisionId,
        workflowRequestId,
        operationKind: 'accrualCorrection',
        subjectRef: corrInput.accountId,
      });
      const res = await executeNidhiAccrualCorrection(actor, matrix, corrInput, {
        expectedQuoteHash: decisions.expectedQuoteHash,
        correctionDecisionId,
        receiptDecisionId: decisions.receiptDecisionId,
        reversalDecisionId: decisions.reversalDecisionId,
        adjustmentDecisionId: decisions.adjustmentDecisionId,
      });
      await markWorkflowExecuted(actor, {
        requestId: workflowRequestId,
        policyDecisionId: correctionDecisionId,
        operationKind: 'accrualCorrection',
        subjectRef: corrInput.accountId,
      });
      return withNoStore(ok({ id: res.correction.id, status: res.correction.status, replayed: res.replayed }));
    }
    if (input.command === 'quoteSettlement') {
      const { command: _cmd, evidenceArtifactId, evidenceHash: rawHash, ...rest } = input;
      void _cmd;
      const evidenceHash = await resolveServerEvidenceHash(actor, { evidenceHash: rawHash, evidenceArtifactId, fallbackPayload: rest });
      const settlement = await quoteNidhiSettlement(actor, { ...rest, evidenceHash });
      return withNoStore(ok({
        id: settlement.id,
        status: settlement.status,
        quoteHash: settlement.quoteHash,
        netPayable: settlement.netPayable.toFixed(2),
      }));
    }
    if (input.command === 'executeSettlement') {
      const { command: _cmd, workflowRequestId, decisionId: rawDecisionId, approvalDecisionId: rawApprovalDecisionId, unclaimedDecisionId: rawUnclaimedDecisionId, ...rest } = input;
      void _cmd;
      const settlementRow = await prisma.nidhiDepositSettlement.findFirstOrThrow({
        where: { id: rest.settlementId, tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId },
        select: { accountId: true },
      });
      const decisionId = await resolveDecisionIdForOperation(actor, {
        decisionId: rawDecisionId,
        workflowRequestId,
        operationKind: 'approveSettlement',
        subjectRef: settlementRow.accountId,
        expectedTarget: { settlementId: rest.settlementId },
      });
      const approvalDecisionId = await resolveDecisionIdForOperation(actor, {
        decisionId: rawApprovalDecisionId,
        operationKind: 'settlementLiability',
        subjectRef: settlementRow.accountId,
      });
      const unclaimedDecisionId = rest.unclaimed
        ? await resolveDecisionIdForOperation(actor, {
            decisionId: rawUnclaimedDecisionId,
            operationKind: 'settlementLiability',
            subjectRef: settlementRow.accountId,
          })
        : rawUnclaimedDecisionId;
      const res = await executeNidhiSettlement(actor, matrix, {
        ...rest,
        decisionId,
        approvalDecisionId,
        ...(unclaimedDecisionId ? { unclaimedDecisionId } : {}),
      });
      await markWorkflowExecuted(actor, {
        requestId: workflowRequestId,
        policyDecisionId: decisionId,
        operationKind: 'approveSettlement',
        subjectRef: rest.settlementId,
      });
      return withNoStore(ok({ id: res.settlement.id, status: res.settlement.status, replayed: res.replayed }));
    }
    if (input.command === 'settleMaturityPayout') {
      const { command: _cmd, workflowRequestId, decisionId: rawDecisionId, ...rest } = input;
      void _cmd;
      const decisionId = await resolveDecisionIdForOperation(actor, {
        decisionId: rawDecisionId,
        workflowRequestId,
        operationKind: 'maturityPayout',
        expectedTarget: { settlementId: rest.settlementId },
      });
      const res = await settleNidhiMaturityPayout(actor, matrix, { ...rest, decisionId });
      await markWorkflowExecuted(actor, {
        requestId: workflowRequestId,
        policyDecisionId: decisionId,
        operationKind: 'maturityPayout',
        subjectRef: rest.settlementId,
      });
      return withNoStore(ok({ id: res.settlement.id, status: res.settlement.status, replayed: res.replayed }));
    }
    if (input.command === 'settleUnclaimedMaturity') {
      const { command: _cmd, workflowRequestId, evidenceArtifactId, claimantEvidenceHash: rawClaimantHash, decisionId: rawDecisionId, claimantDecisionId: rawClaimantDecisionId, ...rest } = input;
      void _cmd;
      const claimantEvidenceHash = await resolveServerEvidenceHash(actor, {
        evidenceHash: rawClaimantHash,
        evidenceArtifactId,
        fallbackPayload: rest,
      });
      const decisionId = await resolveDecisionIdForOperation(actor, {
        decisionId: rawDecisionId,
        workflowRequestId,
        operationKind: 'maturityPayout',
        expectedTarget: { settlementId: rest.settlementId },
      });
      const claimantDecisionId = await resolveDecisionIdForOperation(actor, {
        decisionId: rawClaimantDecisionId,
        operationKind: 'unclaimedClaim',
        expectedTarget: { settlementId: rest.settlementId },
      });
      const res = await settleNidhiUnclaimedMaturity(actor, matrix, {
        ...rest,
        decisionId,
        claimantDecisionId,
        claimantEvidenceHash,
      });
      await markWorkflowExecuted(actor, {
        requestId: workflowRequestId,
        policyDecisionId: decisionId,
        operationKind: 'maturityPayout',
        subjectRef: rest.settlementId,
      });
      return withNoStore(ok({ id: res.settlement.id, status: res.settlement.status, replayed: res.replayed }));
    }
    if (input.command === 'proposeDepositProductRetirement') {
      const { command: _cmd, evidenceArtifactId, evidenceHash: rawHash, ...rest } = input;
      void _cmd;
      const evidenceHash = await resolveServerEvidenceHash(actor, { evidenceHash: rawHash, evidenceArtifactId, fallbackPayload: rest });
      return withNoStore(ok(await proposeDepositProductRetirement(actor, { ...rest, evidenceHash })));
    }
    if (input.command === 'approveDepositProductRetirement') {
      return withNoStore(ok(await approveDepositProductRetirement(actor, input.approvalId)));
    }
    if (input.command === 'proposeLoanScheme') {
      return withNoStore(ok(await proposeNidhiLoanScheme(actor, input.scheme)));
    }
    if (input.command === 'approveLoanScheme') {
      return withNoStore(ok(await approveNidhiLoanScheme(actor, input.approvalId)));
    }
    if (input.command === 'proposeLoanSchemeRetirement') {
      const { command: _cmd, evidenceArtifactId, evidenceHash: rawHash, ...rest } = input;
      void _cmd;
      const evidenceHash = await resolveServerEvidenceHash(actor, { evidenceHash: rawHash, evidenceArtifactId, fallbackPayload: rest });
      return withNoStore(ok(await proposeLoanSchemeRetirement(actor, { ...rest, evidenceHash })));
    }
    if (input.command === 'approveLoanSchemeRetirement') {
      return withNoStore(ok(await approveLoanSchemeRetirement(actor, input.approvalId)));
    }
    if (input.command === 'issueOrReprintFdCertificate') {
      const { command: _cmd, ...rest } = input;
      void _cmd;
      return withNoStore(ok(await issueOrReprintFdCertificate(actor, rest)));
    }
    if (input.command === 'placeFdLien') {
      const { command: _cmd, ...rest } = input;
      void _cmd;
      return withNoStore(ok(await placeFdLien(actor, rest)));
    }
    if (input.command === 'releaseFdLien') {
      const { command: _cmd, ...rest } = input;
      void _cmd;
      return withNoStore(ok(await releaseFdLien(actor, rest)));
    }
    if (input.command === 'substituteFdLien') {
      const { command: _cmd, evidenceArtifactId, evidenceHash: rawHash, ...rest } = input;
      void _cmd;
      const evidenceHash = await resolveServerEvidenceHash(actor, { evidenceHash: rawHash, evidenceArtifactId, fallbackPayload: rest });
      return withNoStore(ok(await substituteFdLienCollateral(actor, { ...rest, evidenceHash })));
    }
    if (input.command === 'rejectSettlement') {
      const { command: _cmd, ...rest } = input;
      void _cmd;
      return withNoStore(ok(await rejectNidhiSettlement(actor, rest)));
    }
    if (input.command === 'getRdScheduleStatus') {
      return withNoStore(ok(await getRdScheduleStatus(actor, input.accountId, input.businessDate, input.graceDays, input.lateFeeRatePct)));
    }
    if (input.command === 'proposeRdReschedule') {
      const { command: _cmd, ...rest } = input;
      void _cmd;
      return withNoStore(ok(await proposeRdReschedule(actor, rest)));
    }
    if (input.command === 'approveRdReschedule') {
      return withNoStore(ok(await approveRdReschedule(actor, input.approvalId)));
    }
    if (input.command === 'openSavingsAccount') {
      const { command: _cmd, ...rest } = input;
      return withNoStore(ok(await openSavingsAccount(actor, rest)));
    }
    if (input.command === 'postSavingsDeposit') {
      const { command: _cmd, ...rest } = input;
      return withNoStore(ok(await postSavingsDeposit(actor, rest)));
    }
    if (input.command === 'withdrawSavings') {
      const { command: _cmd, ...rest } = input;
      return withNoStore(ok(await withdrawSavings(actor, rest)));
    }
    if (input.command === 'creditSavingsInterest') {
      const { command: _cmd, ...rest } = input;
      return withNoStore(ok(await creditSavingsInterest(actor, rest)));
    }
    if (input.command === 'freezeOrCloseSavingsAccount') {
      const { command: _cmd, ...rest } = input;
      return withNoStore(ok(await freezeOrCloseSavingsAccount(actor, rest)));
    }
    const { command: _cmd, workflowRequestId, evidenceArtifactId, newEvidenceHash: rawNewHash, approvalDecisionId: rawApprovalDec, liabilityDecisionId: rawLiabDec, renewalDecisionId: rawRenewDec, ...renewRest } = input;
    void _cmd;
    const settlementRow = await prisma.nidhiDepositSettlement.findFirstOrThrow({
      where: { id: renewRest.settlementId, tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId },
      select: { accountId: true },
    });
    const newEvidenceHash = await resolveServerEvidenceHash(actor, {
      evidenceHash: rawNewHash,
      evidenceArtifactId,
      fallbackPayload: renewRest,
    });
    const approvalDecisionId = await resolveDecisionIdForOperation(actor, {
      decisionId: rawApprovalDec,
      workflowRequestId,
      operationKind: 'approveSettlement',
      subjectRef: settlementRow.accountId,
      expectedTarget: { settlementId: renewRest.settlementId },
    });
    const liabilityDecisionId = await resolveDecisionIdForOperation(actor, {
      decisionId: rawLiabDec,
      operationKind: 'settlementLiability',
      subjectRef: settlementRow.accountId,
    });
    const renewalDecisionId = await resolveDecisionIdForOperation(actor, {
      decisionId: rawRenewDec,
      operationKind: 'settlementLiability',
      subjectRef: settlementRow.accountId,
    });
    const renewed = await executeNidhiDepositRenewal(actor, matrix, {
      ...renewRest,
      newEvidenceHash,
      approvalDecisionId,
      liabilityDecisionId,
      renewalDecisionId,
    });
    await markWorkflowExecuted(actor, {
      requestId: workflowRequestId,
      policyDecisionId: approvalDecisionId,
      operationKind: 'approveSettlement',
      subjectRef: renewRest.settlementId,
    });
    return withNoStore(ok({
      settlementId: renewed.settlement.id,
      renewedAccountId: renewed.renewedAccountId,
      replayed: renewed.replayed,
    }));
  } catch (err) {
    const code = err instanceof Error ? err.message : 'NIDHI_DEPOSIT_COMMAND_FAILED';
    return withNoStore(fail(code, code.startsWith('NIDHI_') ? 400 : 500));
  }
}
