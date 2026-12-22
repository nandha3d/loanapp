import { z } from 'zod';
import { fail, ok } from '@/lib/api/v1-envelope';
import { resolveNidhiAuthorityRole } from '@/lib/nidhi/authority';
import { getNidhiEdition } from '@/lib/nidhi/edition';
import { approveSandboxPolicyVersion } from '@/lib/nidhi/policyStore';
import { getNidhiWebPolicyActor } from '@/lib/nidhi/webPolicyActor';

const input = z.object({
  versionId: z.string().regex(/^[a-z0-9_-]{1,128}$/i),
  evidenceHash: z.string().regex(/^[a-f0-9]{64}$/i),
  expectedCanonicalDigest: z.string().regex(/^[a-f0-9]{64}$/i),
}).strict();

export async function POST(request: Request) {
  const edition = getNidhiEdition();
  if (!edition) return fail('NIDHI_ROUTE_DISABLED', 404);
  if (request.headers.get('origin') !== edition.origin ||
      request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    return fail('NIDHI_POLICY_ORIGIN_DENIED', 403);
  }
  const actor = await getNidhiWebPolicyActor();
  const reviewer = actor
    ? await resolveNidhiAuthorityRole({
        tenantId: actor.tenantId,
        branchId: actor.branchId,
        userId: actor.userId,
      })
    : null;
  if (!actor || reviewer !== 'checker') {
    return fail('NIDHI_POLICY_AUTHORITY_DENIED', 403);
  }
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail('NIDHI_POLICY_INVALID_APPROVAL', 400);
  try {
    const approval = await approveSandboxPolicyVersion(actor, parsed.data.versionId, parsed.data.evidenceHash, {
      expectedCanonicalDigest: parsed.data.expectedCanonicalDigest,
    });
    return ok({ versionId: approval.versionId });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    switch (message) {
      case 'NIDHI_POLICY_AUTHORITY_DENIED':
      case 'NIDHI_POLICY_SELF_APPROVAL':
        return fail(message, 403);
      case 'NIDHI_POLICY_VERSION_NOT_FOUND':
        return fail(message, 404);
      case 'NIDHI_POLICY_DIGEST_REQUIRED':
      case 'NIDHI_POLICY_INCOMPLETE_FAMILIES':
      case 'NIDHI_INVALID_REGULATORY_SOURCE_URL':
        return fail(message, 400);
      case 'NIDHI_POLICY_ALREADY_APPROVED':
      case 'NIDHI_POLICY_EXPIRED':
      case 'NIDHI_POLICY_DIGEST_MISMATCH':
      case 'NIDHI_POLICY_INTERVAL_OVERLAP':
        return fail(message, 409);
      default:
        return fail('NIDHI_POLICY_APPROVAL_FAILED', 500);
    }
  }
}
