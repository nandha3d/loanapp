import { z } from 'zod';
import { fail, ok } from '@/lib/api/v1-envelope';
import { nidhiEvidenceHash, nidhiMoney, nidhiReference } from '@/lib/nidhi/approvalIntent';
import { getNidhiCustomerApprovalsData, getNidhiCustomerComplianceData } from '@/lib/nidhi/customerGovernance';
import { getNidhiCustomerWorkspace } from '@/lib/nidhi/customerWorkspace';
import { getNidhiCustomerProfile } from '@/lib/nidhi/edition';
import { approveNidhiStatutoryInput, proposeNidhiStatutoryInput } from '@/lib/nidhi/reports';

const commandSchema = z.discriminatedUnion('command', [
  z.object({
    command: z.literal('proposeStatutoryInput'),
    asOfDate: z.iso.date(),
    effectiveFrom: z.iso.date(),
    effectiveTo: z.iso.date(),
    paidUpEquityShareCapital: nidhiMoney,
    netOwnedFunds: nidhiMoney,
    eligibleUnencumberedReserve: nidhiMoney,
    approvedReserveReferenceDate: z.iso.date(),
    npaGrossAmount: nidhiMoney,
    npaProvisionHeld: nidhiMoney,
    evidenceHash: nidhiEvidenceHash,
    sourceDocumentRef: z.string().trim().min(2).max(191),
    caReviewerId: nidhiReference,
    csReviewerId: nidhiReference.optional(),
  }).strict(),
  z.object({
    command: z.literal('approveStatutoryInput'),
    statutoryInputId: nidhiReference,
    evidenceHash: nidhiEvidenceHash,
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

  const [approvals, compliance] = await Promise.all([
    getNidhiCustomerApprovalsData(result.staff),
    getNidhiCustomerComplianceData(
      result.staff,
      result.workspace.businessDate,
      result.workspace.financialAuthority.reviewer,
    ),
  ]);
  return withNoStore(ok({ approvals, compliance }));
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
  if (!parsed.success) return withNoStore(fail('NIDHI_GOVERNANCE_COMMAND_INVALID', 400));

  const reviewer = result.workspace.financialAuthority.reviewer;
  try {
    if (parsed.data.command === 'proposeStatutoryInput') {
      if (reviewer !== 'maker') return withNoStore(fail('NIDHI_POLICY_MAKER_REQUIRED', 403));
      const { command: _cmd, ...rest } = parsed.data;
      void _cmd;
      const created = await proposeNidhiStatutoryInput(result.staff, rest);
      return withNoStore(ok({ id: created.id, asOfDate: created.asOfDate.toISOString().slice(0, 10) }));
    }
    if (reviewer !== 'checker') return withNoStore(fail('NIDHI_POLICY_CHECKER_REQUIRED', 403));
    const approved = await approveNidhiStatutoryInput(result.staff, parsed.data.statutoryInputId, parsed.data.evidenceHash);
    return withNoStore(ok({ id: approved.id, approvedAt: approved.approvedAt }));
  } catch (err) {
    const code = err instanceof Error ? err.message : 'NIDHI_GOVERNANCE_COMMAND_FAILED';
    return withNoStore(fail(code, code.startsWith('NIDHI_') ? 400 : 500));
  }
}
