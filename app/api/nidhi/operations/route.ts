import { z } from 'zod';
import { fail, ok } from '@/lib/api/v1-envelope';
import { nidhiEvidenceHash, nidhiReference } from '@/lib/nidhi/approvalIntent';
import {
  exportNidhiBankPayoutFile,
  exportNidhiTallyManifest,
  tallyManifestInputSchema,
} from '@/lib/nidhi/banking/bankReconciliation';
import { accrualCorrectionInputSchema, quoteNidhiAccrualCorrection } from '@/lib/nidhi/deposits/accrualCorrections';
import { quoteNidhiSettlement, quoteSettlementInputSchema } from '@/lib/nidhi/deposits/settlement';
import { resolveNidhiAuthorityRole } from '@/lib/nidhi/authority';
import { getNidhiEdition } from '@/lib/nidhi/edition';
import {
  approveNidhiPayoutBatch,
  createNidhiPayoutBatch,
  previewNidhiPeriodicPayouts,
  previewPayoutsSchema,
} from '@/lib/nidhi/payouts/payoutEngine';
import { getNidhiWebPolicyActor } from '@/lib/nidhi/webPolicyActor';

const commandSchema = z.discriminatedUnion('command', [
  z.object({ command: z.literal('quoteAccrualCorrection'), correction: accrualCorrectionInputSchema }).strict(),
  z.object({
    command: z.literal('quoteSettlement'),
    settlement: quoteSettlementInputSchema,
  }).strict(),
  z.object({
    command: z.literal('previewPayouts'),
    preview: previewPayoutsSchema,
  }).strict(),
  z.object({
    command: z.literal('createPayoutBatch'),
    batchKey: nidhiReference,
    businessDate: z.iso.date(),
    cutoffDate: z.iso.date(),
  }).strict(),
  z.object({
    command: z.literal('approvePayoutBatch'),
    batchId: nidhiReference,
    payloadHash: nidhiEvidenceHash,
    decisionId: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('exportBankPayout'),
    payoutBatchId: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('exportTallyManifest'),
    manifest: tallyManifestInputSchema,
  }).strict(),
]);

const MAKER_COMMANDS = new Set([
  'quoteAccrualCorrection',
  'quoteSettlement',
  'previewPayouts',
  'createPayoutBatch',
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
  if (!parsed.success) return fail('NIDHI_OPERATIONS_COMMAND_INVALID', 400);

  const input = parsed.data;
  const role = await resolveNidhiAuthorityRole({
    tenantId: actor.tenantId,
    branchId: actor.branchId,
    userId: actor.userId,
  });
  if (input.command === 'previewPayouts') {
    if (!role) return fail('NIDHI_POLICY_AUTHORITY_DENIED', 403);
  } else if (role !== (MAKER_COMMANDS.has(input.command) ? 'maker' : 'checker')) {
    return fail('NIDHI_POLICY_AUTHORITY_DENIED', 403);
  }

  try {
    if (input.command === 'quoteAccrualCorrection') {
      const quote = await quoteNidhiAccrualCorrection(actor, input.correction);
      return ok({ quoteHash: quote.quoteHash, netDelta: quote.netDelta, impactedThrough: quote.impactedThrough });
    }
    if (input.command === 'quoteSettlement') {
      const settlement = await quoteNidhiSettlement(actor, input.settlement);
      return ok({
        settlementId: settlement.id,
        status: settlement.status,
        reviewReason: settlement.reviewReason,
        netPayable: settlement.netPayable.toFixed(2),
        quoteHash: settlement.quoteHash,
      });
    }
    if (input.command === 'previewPayouts') {
      const preview = await previewNidhiPeriodicPayouts(actor, input.preview);
      return ok({ eligibleCount: preview.eligible.length, blockedCount: preview.blocked.length });
    }
    if (input.command === 'createPayoutBatch') {
      const batch = await createNidhiPayoutBatch(actor, {
        batchKey: input.batchKey,
        businessDate: input.businessDate,
        cutoffDate: input.cutoffDate,
      });
      return ok({ batchId: batch.id, status: batch.status, totalNet: batch.totalNet.toFixed(2) });
    }
    if (input.command === 'approvePayoutBatch') {
      const batch = await approveNidhiPayoutBatch(actor, input.batchId, input.payloadHash, input.decisionId);
      return ok({ batchId: batch.id, status: batch.status });
    }
    if (input.command === 'exportBankPayout') {
      const exported = await exportNidhiBankPayoutFile(actor, input.payoutBatchId);
      return ok({ batchId: exported.payoutBatchId, artifact: exported.artifactBody, fileHash: exported.fileHash });
    }
    const manifest = await exportNidhiTallyManifest(actor, input.manifest);
    return ok({ manifestId: manifest.id, voucherCount: manifest.voucherCount, fileHash: manifest.fileHash, xml: manifest.xmlPayload });
  } catch (error) {
    const code = error instanceof Error ? error.message : '';
    if (code === 'NIDHI_POLICY_AUTHORITY_DENIED') return fail(code, 403);
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2025') {
      return fail('NIDHI_OPERATIONS_RECORD_REQUIRED', 404);
    }
    return fail('NIDHI_OPERATIONS_COMMAND_REJECTED', 409);
  }
}
