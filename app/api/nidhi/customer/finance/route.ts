import { z } from 'zod';
import { fail, ok } from '@/lib/api/v1-envelope';
import prisma from '@/lib/db';
import { nidhiReference } from '@/lib/nidhi/approvalIntent';
import {
  exportNidhiBankPayoutFile,
  exportNidhiTallyManifest,
  tallyManifestInputSchema,
} from '@/lib/nidhi/banking/bankReconciliation';
import { getNidhiCustomerFinanceData } from '@/lib/nidhi/customerFinance';
import { getNidhiCustomerWorkspace } from '@/lib/nidhi/customerWorkspace';
import { getNidhiCustomerProfile } from '@/lib/nidhi/edition';

const commandSchema = z.discriminatedUnion('command', [
  z.object({
    command: z.literal('exportBankPayout'),
    payoutBatchId: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('exportTallyManifest'),
    manifest: tallyManifestInputSchema,
  }).strict(),
]);

function withNoStore(res: Response) {
  res.headers.set('Cache-Control', 'private, no-store');
  return res;
}

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const artifact = query.get('artifact');
  const result = await getNidhiCustomerWorkspace(
    request.headers.get('x-branch-id') ?? (artifact ? query.get('branchId') : null) ?? undefined,
  );
  if (result.status === 'unavailable') return withNoStore(fail('NIDHI_ROUTE_DISABLED', 404));
  if (result.status === 'denied') return withNoStore(fail('NIDHI_SCOPE_DENIED', 403));

  if (artifact !== null) {
    if (result.workspace.financialAuthority.reviewer !== 'checker') {
      return withNoStore(fail('NIDHI_POLICY_AUTHORITY_DENIED', 403));
    }
    const id = nidhiReference.safeParse(query.get('id'));
    if (!id.success || (artifact !== 'bank' && artifact !== 'tally')) {
      return withNoStore(fail('NIDHI_FINANCE_COMMAND_INVALID', 400));
    }
    const { tenantId, appType, branchId } = result.staff;
    const where = { id: id.data, tenantId, appType, branchId };
    const bank = artifact === 'bank';
    const payload = bank
      ? (await prisma.nidhiBankExportBatch.findFirst({ where, select: { artifactBody: true } }))?.artifactBody
      : (await prisma.nidhiTallyExportManifest.findFirst({ where, select: { xmlPayload: true } }))?.xmlPayload;
    if (payload == null) return withNoStore(fail('NIDHI_EXPORT_NOT_FOUND', 404));
    const filename = bank ? 'nidhi-bank-payout-sandbox.txt' : 'nidhi-tally-sandbox.xml';
    return withNoStore(new Response(payload, {
      headers: {
        'Content-Type': bank ? 'text/plain; charset=utf-8' : 'application/xml; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'X-Content-Type-Options': 'nosniff',
      },
    }));
  }

  return withNoStore(ok(await getNidhiCustomerFinanceData(result.staff)));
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
  if (result.workspace.financialAuthority.reviewer !== 'checker') {
    return withNoStore(fail('NIDHI_POLICY_AUTHORITY_DENIED', 403));
  }

  const parsed = commandSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return withNoStore(fail('NIDHI_FINANCE_COMMAND_INVALID', 400));

  try {
    if (parsed.data.command === 'exportBankPayout') {
      const exported = await exportNidhiBankPayoutFile(result.staff, parsed.data.payoutBatchId);
      return withNoStore(ok({ batchId: exported.payoutBatchId, fileHash: exported.fileHash }));
    }
    const manifest = await exportNidhiTallyManifest(result.staff, parsed.data.manifest);
    return withNoStore(ok({
      manifestId: manifest.id,
      fileHash: manifest.fileHash,
      voucherCount: manifest.voucherCount,
      totalDebit: manifest.totalDebit.toFixed(2),
      totalCredit: manifest.totalCredit.toFixed(2),
    }));
  } catch (err) {
    const code = err instanceof Error ? err.message : 'NIDHI_FINANCE_COMMAND_FAILED';
    return withNoStore(fail(code, code.startsWith('NIDHI_') ? 400 : 500));
  }
}
