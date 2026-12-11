import { z } from 'zod';
import { fail, ok } from '@/lib/api/v1-envelope';
import { completeNidhiPasswordReset, requestNidhiPasswordReset } from '@/lib/nidhi/authRecovery';
import { getNidhiEdition, getNidhiHostedProfile } from '@/lib/nidhi/edition';

const commandSchema = z.discriminatedUnion('command', [
  z.object({
    command: z.literal('requestReset'),
    identifier: z.string().trim().min(1).max(160),
  }).strict(),
  z.object({
    command: z.literal('completeReset'),
    identifier: z.string().trim().min(1).max(160),
    code: z.string().trim().min(6).max(64),
    newPassword: z.string().min(8).max(128),
    authenticator: z.object({
      setupToken: z.string().min(1).max(4096),
      code: z.string().regex(/^\d{6}$/),
    }).strict().optional(),
  }).strict(),
]);

export async function POST(request: Request) {
  const response = await handleReset(request);
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

async function handleReset(request: Request) {
  const edition = getNidhiEdition();
  const hosted = getNidhiHostedProfile();
  if (!edition || (process.env.NODE_ENV === 'production' && !hosted)) {
    return fail('NIDHI_ROUTE_DISABLED', 404);
  }
  if (
    request.headers.get('origin') !== edition.origin ||
    request.headers.get('content-type')?.split(';')[0] !== 'application/json'
  ) {
    return fail('NIDHI_POLICY_ORIGIN_DENIED', 403);
  }

  const parsed = commandSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return fail('NIDHI_AUTH_RESET_INVALID', 400);
  }

  try {
    if (parsed.data.command === 'requestReset') {
      if (hosted) return ok({ sent: true });
      const result = await requestNidhiPasswordReset(request, parsed.data.identifier);
      return ok(result);
    }
    const result = await completeNidhiPasswordReset(request, parsed.data);
    return ok(result);
  } catch (err) {
    const code = err instanceof Error ? err.message : 'NIDHI_AUTH_RESET_FAILED';
    const status = code === 'NIDHI_RATE_LIMITED' ? 429 : code.startsWith('NIDHI_') ? 400 : 500;
    return fail(code.startsWith('NIDHI_') ? code : 'NIDHI_AUTH_RESET_FAILED', status);
  }
}
