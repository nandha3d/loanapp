import { z } from 'zod';
import { fail, ok } from '@/lib/api/v1-envelope';
import { nidhiEvidenceHash, nidhiMoney, nidhiReference } from '@/lib/nidhi/approvalIntent';
import { getNidhiCustomerDepositsData, quoteNidhiCustomerDeposit } from '@/lib/nidhi/customerDeposits';
import { getNidhiCustomerWorkspace } from '@/lib/nidhi/customerWorkspace';
import { applyNidhiDepositAccount } from '@/lib/nidhi/deposits/accounts';
import { depositMonths } from '@/lib/nidhi/deposits/terms';
import { getNidhiCustomerProfile } from '@/lib/nidhi/edition';

const commandSchema = z.discriminatedUnion('command', [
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
    if (parsed.data.command === 'quoteDeposit') {
      const { command: _cmd, ...rest } = parsed.data;
      void _cmd;
      return withNoStore(ok(await quoteNidhiCustomerDeposit(result.staff, rest)));
    }
    if (result.workspace.financialAuthority.reviewer !== 'maker') {
      return withNoStore(fail('NIDHI_MAKER_AUTHORITY_REQUIRED', 403));
    }
    const { command: _cmd, ...rest } = parsed.data;
    void _cmd;
    const created = await applyNidhiDepositAccount(result.staff, rest);
    return withNoStore(ok({
      id: created.id,
      accountNumber: created.accountNumber,
      kind: created.kind,
      status: created.status,
      maturityDate: created.maturityDate.toISOString().slice(0, 10),
    }));
  } catch (err) {
    const code = err instanceof Error ? err.message : 'NIDHI_DEPOSIT_COMMAND_FAILED';
    return withNoStore(fail(code, code.startsWith('NIDHI_') ? 400 : 500));
  }
}
