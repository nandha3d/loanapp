import { z } from 'zod';
import { fail, ok } from '@/lib/api/v1-envelope';
import { nidhiCount, nidhiEvidenceHash, nidhiMoney, nidhiReference } from '@/lib/nidhi/approvalIntent';
import { getNidhiCustomerSharesData } from '@/lib/nidhi/customerMembers';
import { getNidhiCustomerWorkspace } from '@/lib/nidhi/customerWorkspace';
import { getNidhiCustomerProfile } from '@/lib/nidhi/edition';
import { createNidhiDividendPayoutBatch } from '@/lib/nidhi/membership/dividendPayouts';
import { requestNidhiShares } from '@/lib/nidhi/membership/shares';

const commandSchema = z.discriminatedUnion('command', [
  z.object({
    command: z.literal('requestShares'),
    memberId: nidhiReference,
    shareCount: nidhiCount,
    idempotencyKey: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('prepareDividendBatch'),
    declarationId: nidhiReference,
    memberProfileId: nidhiReference,
    batchKey: nidhiReference,
    businessDate: z.iso.date(),
    taxAmount: nidhiMoney,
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

  return withNoStore(ok(await getNidhiCustomerSharesData(result.staff)));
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
  if (!parsed.success) return withNoStore(fail('NIDHI_SHARE_COMMAND_INVALID', 400));

  if (result.workspace.financialAuthority.reviewer !== 'maker') {
    return withNoStore(fail('NIDHI_MAKER_AUTHORITY_REQUIRED', 403));
  }

  try {
    if (parsed.data.command === 'requestShares') {
      const { command: _cmd, ...rest } = parsed.data;
      void _cmd;
      const app = await requestNidhiShares(result.staff, rest);
      return withNoStore(ok({
        id: app.id,
        shareCount: app.shareCount,
        totalAmount: app.totalAmount.toFixed(2),
      }));
    }
    const { command: _cmd, ...rest } = parsed.data;
    void _cmd;
    const batch = await createNidhiDividendPayoutBatch(result.staff, rest);
    return withNoStore(ok({ id: batch.id, batchKey: batch.batchKey, status: batch.status }));
  } catch (err) {
    const code = err instanceof Error ? err.message : 'NIDHI_SHARE_COMMAND_FAILED';
    return withNoStore(fail(code, code.startsWith('NIDHI_') ? 400 : 500));
  }
}
