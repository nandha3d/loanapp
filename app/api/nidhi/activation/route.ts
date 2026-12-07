import { z } from 'zod';
import { auth } from '@/lib/auth';
import { fail, ok } from '@/lib/api/v1-envelope';
import { createSandboxBranch, runEnsureCoaAndPeriod } from '@/lib/nidhi/activation';
import { getNidhiEdition, isNidhiStaffScope } from '@/lib/nidhi/edition';

const commandSchema = z.discriminatedUnion('command', [
  z.object({
    command: z.literal('createSandboxBranch'),
    name: z.string().trim().min(2).max(80),
    code: z.string().trim().regex(/^[a-z0-9_-]{2,16}$/i),
  }).strict(),
  z.object({
    command: z.literal('ensureOpenPeriodAndCoa'),
  }).strict(),
]);

export async function POST(request: Request) {
  const edition = getNidhiEdition();
  if (!edition || process.env.NODE_ENV === 'production') {
    return fail('NIDHI_ROUTE_DISABLED', 404);
  }
  if (
    request.headers.get('origin') !== edition.origin ||
    request.headers.get('content-type')?.split(';')[0] !== 'application/json'
  ) {
    return fail('NIDHI_POLICY_ORIGIN_DENIED', 403);
  }

  const session = await auth();
  const user = session?.user;
  if (!user?.id || !isNidhiStaffScope(edition, user) || user.role !== 'superadmin') {
    return fail('NIDHI_ACTIVATION_FORBIDDEN', 403);
  }

  const parsed = commandSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return fail('NIDHI_ACTIVATION_COMMAND_INVALID', 400);
  }

  const actor = {
    tenantId: user.tenantId,
    appType: user.appType,
    role: user.role,
    userId: user.id,
  };

  try {
    if (parsed.data.command === 'createSandboxBranch') {
      return ok(await createSandboxBranch(actor, parsed.data));
    }
    return ok(await runEnsureCoaAndPeriod(actor));
  } catch (err) {
    const code = err instanceof Error ? err.message : 'NIDHI_ACTIVATION_FAILED';
    return fail(code, code.startsWith('NIDHI_') ? 400 : 500);
  }
}
