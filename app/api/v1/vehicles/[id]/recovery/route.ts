import { NextRequest } from 'next/server';
import { requireMobileContext } from '@/lib/api/v1-auth';
import { ok, fail } from '@/lib/api/v1-envelope';
import { recoveryDetails, changeRecovery, RecoveryError } from '@/lib/autofinance/recovery';

type Params = { params: Promise<{ id: string }> };
async function handle(req: NextRequest, { params }: Params) {
  const auth = await requireMobileContext(req);
  if (auth.response) return auth.response;
  const { id } = await params;
  try {
    if (req.method === 'GET') return ok(await recoveryDetails(auth.context, id));
    const body = await req.json().catch(() => null);
    if (!body?.updatedAt || typeof body.updatedAt !== 'string') return fail('Missing revision', 400);
    return ok(await changeRecovery(auth.context, id, body, body.updatedAt));
  } catch (e) {
    if (e instanceof RecoveryError) return fail(e.message, e.status);
    if ((e as { code?: string }).code === 'P2002') return fail('Loan already linked', 409);
    throw e;
  }
}
export { handle as GET, handle as POST };
