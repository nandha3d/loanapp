import { z } from 'zod';
import { fail, ok } from '@/lib/api/v1-envelope';
import { nidhiEvidenceHash, nidhiReference } from '@/lib/nidhi/approvalIntent';
import { exportNidhiBankPayoutFile } from '@/lib/nidhi/banking/bankReconciliation';
import { resolveNidhiAuthorityRole } from '@/lib/nidhi/authority';
import { getNidhiEdition } from '@/lib/nidhi/edition';
import { createNidhiDividendPayoutBatch, dividendPayoutDraftSchema } from '@/lib/nidhi/membership/dividendPayouts';
import { approveNidhiPayoutBatch } from '@/lib/nidhi/payouts/payoutEngine';
import { getNidhiWebPolicyActor } from '@/lib/nidhi/webPolicyActor';

const commandSchema = z.discriminatedUnion('command', [
  z.object({ command: z.literal('draft'), payment: dividendPayoutDraftSchema }).strict(),
  z.object({ command: z.literal('approve'), batchId: nidhiReference, payloadHash: nidhiEvidenceHash, decisionId: nidhiReference }).strict(),
  z.object({ command: z.literal('export'), batchId: nidhiReference }).strict(),
]);

export async function POST(request: Request) {
  const edition = getNidhiEdition();
  if (!edition || process.env.NODE_ENV === 'production') return fail('NIDHI_ROUTE_DISABLED', 404);
  if (request.headers.get('origin') !== edition.origin || request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    return fail('NIDHI_POLICY_ORIGIN_DENIED', 403);
  }
  const branch = nidhiReference.safeParse(request.headers.get('x-branch-id'));
  if (!branch.success) return fail('NIDHI_POLICY_AUTHORITY_DENIED', 403);
  const actor = await getNidhiWebPolicyActor(branch.data);
  if (!actor) return fail('NIDHI_POLICY_AUTHORITY_DENIED', 403);
  const parsed = commandSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail('NIDHI_DIVIDEND_COMMAND_INVALID', 400);
  const input = parsed.data;
  const expectedRole = input.command === 'draft' ? 'maker' : 'checker';
  const role = await resolveNidhiAuthorityRole({
    tenantId: actor.tenantId,
    branchId: actor.branchId,
    userId: actor.userId,
  });
  if (role !== expectedRole) return fail('NIDHI_POLICY_AUTHORITY_DENIED', 403);
  try {
    if (input.command === 'draft') {
      const batch = await createNidhiDividendPayoutBatch(actor, input.payment);
      return ok({ batchId: batch.id });
    }
    if (input.command === 'approve') {
      const batch = await approveNidhiPayoutBatch(actor, input.batchId, input.payloadHash, input.decisionId, 'DIVIDEND');
      return ok({ batchId: batch.id });
    }
    const artifact = await exportNidhiBankPayoutFile(actor, input.batchId, 'DIVIDEND');
    return ok({ batchId: artifact.payoutBatchId, artifact: artifact.artifactBody });
  } catch (error) {
    const code = error instanceof Error ? error.message : '';
    if (code === 'NIDHI_POLICY_AUTHORITY_DENIED') return fail(code, 403);
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2025') {
      return fail('NIDHI_DIVIDEND_RECORD_REQUIRED', 404);
    }
    return fail('NIDHI_DIVIDEND_COMMAND_REJECTED', 409);
  }
}
