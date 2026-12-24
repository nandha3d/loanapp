import { NextRequest } from 'next/server';
import { requireMobileContext } from '@/lib/api/v1-auth';
import { fail } from '@/lib/api/v1-envelope';
import { goldReceipt } from '@/lib/gold/receipt';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireMobileContext(req);
  if (auth.response) return auth.response;
  if (auth.context.appType !== 'goldloan') return fail('Forbidden', 403);
  return goldReceipt(auth.context, (await params).id, true);
}
