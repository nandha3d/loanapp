import { z } from 'zod';
import { fail, ok } from '@/lib/api/v1-envelope';
import { changeOwnNidhiPassword, getNidhiOwnProfile, revokeOwnOtherSessions } from '@/lib/nidhi/customerAdmin';
import { getNidhiCustomerWorkspace } from '@/lib/nidhi/customerWorkspace';
import { getNidhiCustomerProfile } from '@/lib/nidhi/edition';

const commandSchema = z.discriminatedUnion('command', [
  z.object({
    command: z.literal('changePassword'),
    currentPassword: z.string().min(1).max(128),
    newPassword: z.string().min(8).max(128),
  }).strict(),
  z.object({
    command: z.literal('revokeSessions'),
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

  return withNoStore(ok(await getNidhiOwnProfile(result.staff)));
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
  if (!parsed.success) return withNoStore(fail('NIDHI_PROFILE_COMMAND_INVALID', 400));

  try {
    if (parsed.data.command === 'changePassword') {
      return withNoStore(ok(await changeOwnNidhiPassword(result.staff, parsed.data)));
    }
    return withNoStore(ok(await revokeOwnOtherSessions(result.staff)));
  } catch (err) {
    const code = err instanceof Error ? err.message : 'NIDHI_PROFILE_COMMAND_FAILED';
    return withNoStore(fail(code, code.startsWith('NIDHI_') ? 400 : 500));
  }
}
