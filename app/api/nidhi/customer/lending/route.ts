import { z } from 'zod';
import { fail, ok } from '@/lib/api/v1-envelope';
import prisma from '@/lib/db';
import { buildSandboxLedgerMatrixSummary } from '@/lib/nidhi/activation';
import { nidhiEvidenceHash, nidhiMoney, nidhiReference } from '@/lib/nidhi/approvalIntent';
import { getNidhiCustomerLendingData } from '@/lib/nidhi/customerLending';
import { assertNidhiCustomerMutationAllowed, getNidhiCustomerWorkspace } from '@/lib/nidhi/customerWorkspace';
import { getNidhiCustomerProfile } from '@/lib/nidhi/edition';
import {
  approveNidhiLendingPolicyTerms,
  fundNidhiSecuredLoanInTx,
  proposeNidhiLendingPolicyTerms,
  quoteNidhiSecuredLoanFromServer,
  sanctionNidhiSecuredLoanInTx,
  settleNidhiSecuredLoanInTx,
} from '@/lib/nidhi/lending';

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
]);

const MAKER_COMMANDS = new Set(['quoteLoan', 'proposeTerms']);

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
  if (input.command === 'quoteLoan') {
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
  } catch (err) {
    const code = err instanceof Error ? err.message : 'NIDHI_LOAN_COMMAND_FAILED';
    return withNoStore(fail(code, code.startsWith('NIDHI_') ? 400 : 500));
  }
}
