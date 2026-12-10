import { z } from 'zod';
import { fail, ok } from '@/lib/api/v1-envelope';
import prisma from '@/lib/db';
import { buildSandboxLedgerMatrixSummary } from '@/lib/nidhi/activation';
import { nidhiEvidenceHash, nidhiMoney, nidhiReference } from '@/lib/nidhi/approvalIntent';
import { getNidhiCustomerLendingData } from '@/lib/nidhi/customerLending';
import { assertNidhiCustomerMutationAllowed, getNidhiCustomerWorkspace } from '@/lib/nidhi/customerWorkspace';
import { getNidhiCustomerProfile } from '@/lib/nidhi/edition';
import {
  approveCollateralDisposal,
  approveCollateralRelease,
  intakeGoldOrSilverAppraisal,
  intakePropertyCollateral,
  moveCollateralPacket,
  proposeCollateralDisposal,
  proposeCollateralRelease,
  reportCustodyDiscrepancy,
  revalueCollateral,
  acceptCollateralDualCustody,
} from '@/lib/nidhi/collateralCustody';
import {
  approveLoanWriteOff,
  approveNidhiLendingPolicyTerms,
  executeLoanForeclosureQuote,
  fundNidhiSecuredLoanInTx,
  generateLoanClosureCertificate,
  proposeLoanWriteOff,
  proposeNidhiLendingPolicyTerms,
  quoteLoanForeclosure,
  quoteNidhiSecuredLoanFromServer,
  sanctionNidhiSecuredLoanInTx,
  settleNidhiSecuredLoanInTx,
} from '@/lib/nidhi/lending';
import {
  collateralDisposalSchema,
  goldAppraisalSchema,
  nidhiUpperRef,
  propertyCollateralSchema,
} from '@/lib/nidhi/lendingLifecycleRules';

const collateralClassSchema = z.enum(['GOLD', 'PROPERTY', 'FD_LIEN']);

const commandSchema = z.discriminatedUnion('command', [
  z.object({
    command: z.literal('quoteLoan'),
    customerId: nidhiReference,
    collateralClass: collateralClassSchema,
    collateralId: nidhiReference.optional(),
    requestedPrincipal: nidhiMoney,
    tenureMonths: z.number().int().positive().max(120),
    annualRatePct: z.number().nonnegative().max(50),
  }).strict(),
  z.object({
    command: z.literal('proposeTerms'),
    policyVersionId: nidhiReference,
    collateralClass: collateralClassSchema,
    maxLtvPct: nidhiMoney,
    maxTenureMonths: z.number().int().positive().max(120),
    maxRateSpreadPct: nidhiMoney,
    memberExposureCap: nidhiMoney,
    maxValuationAgeDays: z.number().int().positive().max(365),
    requireFirstNamedJointHolder: z.boolean().optional(),
    evidenceHash: nidhiEvidenceHash,
  }).strict(),
  z.object({
    command: z.literal('approveTerms'),
    termsId: nidhiReference,
    evidenceHash: nidhiEvidenceHash,
  }).strict(),
  z.object({
    command: z.literal('sanctionLoan'),
    loanCode: nidhiReference,
    customerId: nidhiReference,
    collateralClass: collateralClassSchema,
    collateralId: nidhiReference,
    requestedPrincipal: nidhiMoney,
    tenureMonths: z.number().int().positive().max(120),
    annualRatePct: z.number().nonnegative().max(50),
    startDate: z.iso.date(),
    lendingTermsId: nidhiReference,
    policyVersionId: nidhiReference,
    decisionId: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('fundLoan'),
    loanId: nidhiReference,
    sourceRef: nidhiReference,
    sequence: z.number().int().positive(),
    businessDate: z.iso.date(),
    fundingDecisionId: nidhiReference,
    ledgerDecisionId: nidhiReference,
    settlementLineId: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('settleLoan'),
    loanId: nidhiReference,
    closureDecisionId: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('quoteForeclosure'),
    loanId: nidhiReference,
    asOfDate: z.iso.date(),
    accruedInterest: nidhiMoney.default('0.00'),
    permittedCharges: nidhiMoney.default('0.00'),
  }).strict(),
  z.object({
    command: z.literal('executeForeclosure'),
    loanId: nidhiReference,
    asOfDate: z.iso.date(),
    accruedInterest: nidhiMoney.default('0.00'),
    permittedCharges: nidhiMoney.default('0.00'),
    quoteHash: nidhiEvidenceHash,
    paymentMode: z.enum(['BANK_TRANSFER', 'CASH', 'INTERNAL_ADJUSTMENT']).default('BANK_TRANSFER'),
    evidenceHash: nidhiEvidenceHash.optional(),
  }).strict(),
  z.object({
    command: z.literal('getClosureCertificate'),
    loanId: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('proposeWriteOff'),
    loanId: nidhiReference,
    reason: z.string().trim().min(5).max(500),
    boardResolutionRef: nidhiUpperRef,
    evidenceHash: nidhiEvidenceHash,
  }).strict(),
  z.object({
    command: z.literal('approveWriteOff'),
    approvalId: nidhiReference,
  }).strict(),
  goldAppraisalSchema.extend({ command: z.literal('intakeGoldCollateral') }).strict(),
  propertyCollateralSchema.extend({ command: z.literal('intakePropertyCollateral') }).strict(),
  z.object({
    command: z.literal('acceptDualCustody'),
    barcode: nidhiUpperRef,
  }).strict(),
  z.object({
    command: z.literal('moveCustodyPacket'),
    barcode: nidhiUpperRef,
    fromLocation: z.string().trim().min(2).max(120),
    toLocation: z.string().trim().min(2).max(120),
    reason: z.string().trim().min(3).max(255),
  }).strict(),
  z.object({
    command: z.literal('reportCustodyDiscrepancy'),
    barcode: nidhiUpperRef,
    expectedLocation: z.string().trim().min(2).max(120),
    actualLocation: z.string().trim().min(2).max(120),
    details: z.string().trim().min(5).max(500),
  }).strict(),
  z.object({
    command: z.literal('revalueCollateral'),
    barcode: nidhiUpperRef,
    newMarketValue: nidhiMoney,
    loanOutstandingPrincipal: nidhiMoney,
    source: z.string().trim().min(2).max(120),
    evidenceHash: nidhiEvidenceHash.optional(),
  }).strict(),
  z.object({
    command: z.literal('proposeCollateralRelease'),
    barcode: nidhiUpperRef,
    loanId: nidhiReference,
    recipientName: z.string().trim().min(2).max(120),
    recipientIdProof: z.string().trim().min(4).max(80),
    evidenceHash: nidhiEvidenceHash,
  }).strict(),
  z.object({
    command: z.literal('approveCollateralRelease'),
    approvalId: nidhiReference,
  }).strict(),
  collateralDisposalSchema.extend({
    command: z.literal('proposeCollateralDisposal'),
    barcode: nidhiUpperRef,
  }).strict(),
  z.object({
    command: z.literal('approveCollateralDisposal'),
    approvalId: nidhiReference,
  }).strict(),
]);

const READ_COMMANDS = new Set(['quoteLoan', 'quoteForeclosure', 'getClosureCertificate']);
const MAKER_COMMANDS = new Set([
  'quoteLoan',
  'proposeTerms',
  'intakeGoldCollateral',
  'intakePropertyCollateral',
  'proposeWriteOff',
  'proposeCollateralRelease',
  'proposeCollateralDisposal',
]);

function withNoStore(res: Response) {
  res.headers.set('Cache-Control', 'private, no-store');
  return res;
}

export async function GET(request: Request) {
  const result = await getNidhiCustomerWorkspace(request.headers.get('x-branch-id') ?? undefined);
  if (result.status === 'unavailable') return withNoStore(fail('NIDHI_ROUTE_DISABLED', 404));
  if (result.status === 'denied') return withNoStore(fail('NIDHI_SCOPE_DENIED', 403));

  return withNoStore(ok(await getNidhiCustomerLendingData(result.staff)));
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
  if (!parsed.success) return withNoStore(fail('NIDHI_LOAN_COMMAND_INVALID', 400));
  try {
    await assertNidhiCustomerMutationAllowed(result, parsed.data.command);
  } catch {
    return withNoStore(fail('NIDHI_DEMO_READ_ONLY', 403));
  }

  const input = parsed.data;
  const role = result.workspace.financialAuthority.reviewer;
  if (READ_COMMANDS.has(input.command)) {
    if (!role) return withNoStore(fail('NIDHI_POLICY_AUTHORITY_DENIED', 403));
  } else if (role !== (MAKER_COMMANDS.has(input.command) ? 'maker' : 'checker')) {
    return withNoStore(fail('NIDHI_POLICY_AUTHORITY_DENIED', 403));
  }

  try {
    const actor = result.staff;
    if (input.command === 'quoteLoan') {
      return withNoStore(ok(await quoteNidhiSecuredLoanFromServer(actor, input)));
    }
    if (input.command === 'proposeTerms') {
      const terms = await proposeNidhiLendingPolicyTerms(actor, input);
      return withNoStore(ok({ termsId: terms.id, collateralClass: terms.collateralClass }));
    }
    if (input.command === 'approveTerms') {
      const terms = await approveNidhiLendingPolicyTerms(actor, input.termsId, input.evidenceHash);
      return withNoStore(ok({ termsId: terms.id, approvedAt: terms.approvedAt }));
    }
    if (input.command === 'sanctionLoan') {
      const loan = await prisma.$transaction(
        (tx) =>
          sanctionNidhiSecuredLoanInTx(tx, actor, {
            ...input,
            startDate: new Date(`${input.startDate}T00:00:00.000Z`),
          }),
        { isolationLevel: 'RepeatableRead' },
      );
      return withNoStore(ok({ loanId: loan.id, loanCode: loan.loanCode, status: loan.status }));
    }
    if (input.command === 'fundLoan') {
      const { matrix } = buildSandboxLedgerMatrixSummary();
      const funded = await prisma.$transaction(
        (tx) =>
          fundNidhiSecuredLoanInTx(tx, actor, matrix, {
            loanId: input.loanId,
            sourceRef: input.sourceRef,
            sequence: input.sequence,
            businessDate: input.businessDate,
            fundingDecisionId: input.fundingDecisionId,
            ledgerDecisionId: input.ledgerDecisionId,
            settlementLineId: input.settlementLineId,
          }),
        { isolationLevel: 'RepeatableRead' },
      );
      return withNoStore(ok({
        loanId: funded.loan.id,
        loanCode: funded.loan.loanCode,
        status: funded.loan.status,
        eventId: funded.event.id,
      }));
    }
    if (input.command === 'settleLoan') {
      const loan = await prisma.$transaction(
        (tx) =>
          settleNidhiSecuredLoanInTx(tx, actor, {
            loanId: input.loanId,
            closureDecisionId: input.closureDecisionId,
            releasedById: actor.userId,
          }),
        { isolationLevel: 'RepeatableRead' },
      );
      return withNoStore(ok({ loanId: loan.id, status: loan.status, closureType: loan.closureType }));
    }
    if (input.command === 'quoteForeclosure') {
      return withNoStore(ok(await quoteLoanForeclosure(actor, input)));
    }
    if (input.command === 'executeForeclosure') {
      return withNoStore(ok(await executeLoanForeclosureQuote(actor, input)));
    }
    if (input.command === 'getClosureCertificate') {
      return withNoStore(ok(await generateLoanClosureCertificate(actor, input.loanId)));
    }
    if (input.command === 'proposeWriteOff') {
      const approval = await proposeLoanWriteOff(actor, input);
      return withNoStore(ok({ approvalId: approval.id, status: approval.status }));
    }
    if (input.command === 'approveWriteOff') {
      return withNoStore(ok(await approveLoanWriteOff(actor, input.approvalId)));
    }
    if (input.command === 'intakeGoldCollateral') {
      const { command: _cmd, ...payload } = input;
      return withNoStore(ok(await intakeGoldOrSilverAppraisal(actor, payload)));
    }
    if (input.command === 'intakePropertyCollateral') {
      const { command: _cmd, ...payload } = input;
      return withNoStore(ok(await intakePropertyCollateral(actor, payload)));
    }
    if (input.command === 'acceptDualCustody') {
      return withNoStore(ok(await acceptCollateralDualCustody(actor, input.barcode)));
    }
    if (input.command === 'moveCustodyPacket') {
      return withNoStore(ok(await moveCollateralPacket(actor, input)));
    }
    if (input.command === 'reportCustodyDiscrepancy') {
      return withNoStore(ok(await reportCustodyDiscrepancy(actor, input)));
    }
    if (input.command === 'revalueCollateral') {
      return withNoStore(ok(await revalueCollateral(actor, input)));
    }
    if (input.command === 'proposeCollateralRelease') {
      const approval = await proposeCollateralRelease(actor, input);
      return withNoStore(ok({ approvalId: approval.id, status: approval.status }));
    }
    if (input.command === 'approveCollateralRelease') {
      return withNoStore(ok(await approveCollateralRelease(actor, input.approvalId)));
    }
    if (input.command === 'proposeCollateralDisposal') {
      const { command: _cmd, ...payload } = input;
      const approval = await proposeCollateralDisposal(actor, payload);
      return withNoStore(ok({ approvalId: approval.id, status: approval.status }));
    }
    const disposed = await approveCollateralDisposal(actor, input.approvalId);
    return withNoStore(ok(disposed));
  } catch (err) {
    const code = err instanceof Error ? err.message : 'NIDHI_LOAN_COMMAND_FAILED';
    return withNoStore(fail(code, code.startsWith('NIDHI_') ? 400 : 500));
  }
}
