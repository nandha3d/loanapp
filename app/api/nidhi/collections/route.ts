import { z } from 'zod';
import { fail, ok } from '@/lib/api/v1-envelope';
import { nidhiMoney, nidhiReference } from '@/lib/nidhi/approvalIntent';
import { quoteNidhiCollectionFromServer } from '@/lib/nidhi/collections';
import { getNidhiEdition } from '@/lib/nidhi/edition';
import { sandboxPolicyReviewerRole } from '@/lib/nidhi/policyStore';
import { getNidhiWebPolicyActor } from '@/lib/nidhi/webPolicyActor';

const commandSchema = z.discriminatedUnion('command', [
  z.object({
    command: z.literal('quoteCollection'),
    customerId: nidhiReference,
    requestId: nidhiReference,
    collectionDate: z.iso.date(),
    paymentMode: z.enum(['cash', 'verified_upi', 'cheque', 'bank_transfer']),
    upiReference: z.string().trim().max(128).optional(),
    allocations: z.array(
      z.object({
        targetType: z.enum(['loan', 'rd_installment', 'fd_installment', 'fee']),
        targetId: nidhiReference,
        amount: nidhiMoney,
      }).strict(),
    ).min(1),
  }).strict(),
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
  if (!actor || !sandboxPolicyReviewerRole(actor.userId)) return fail('NIDHI_POLICY_AUTHORITY_DENIED', 403);

  const parsed = commandSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail('NIDHI_COLLECTION_COMMAND_INVALID', 400);

  try {
    const quote = await quoteNidhiCollectionFromServer(actor, parsed.data);
    return ok(quote);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'NIDHI_COLLECTION_COMMAND_FAILED';
    return fail(message, message.startsWith('NIDHI_') ? 400 : 500);
  }
}
