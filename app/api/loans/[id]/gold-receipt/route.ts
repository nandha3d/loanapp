import { requireApiContext } from '@/lib/apiAuth';
import { goldReceipt } from '@/lib/gold/receipt';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const authResult = await requireApiContext();
  if (authResult.response) return authResult.response;
  const { context } = authResult;
  const { id } = await params;
  return goldReceipt(context, id);
}
