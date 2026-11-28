import { z } from 'zod';
import { fail } from '@/lib/api/v1-envelope';
import { getPlayPortfolio } from '@/lib/playStaff/portfolio';
import { getPlayStaffAccount, playOk } from '@/lib/playStaff/session';
import { findPlayWorkspace, getPlayWorkspaces } from '@/lib/playStaff/workspaces';

const identifier = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
const query = z.object({ record: identifier.optional(), before: identifier.optional() }).strict();

export async function GET(request: Request) {
  const result = query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!result.success || (result.data.record && result.data.before)) return fail('Invalid portfolio request', 400);
  try {
    const account = await getPlayStaffAccount(request);
    if (!account) return fail('Unauthorized', 401);
    const workspace = findPlayWorkspace(request, await getPlayWorkspaces(account));
    const capability = workspace?.appType === 'chitfunds' ? 'chit.records.read' : 'portfolio.read';
    if (!workspace?.capabilities.includes(capability)) return fail('Workspace unavailable', 403);
    const data = await getPlayPortfolio(account, workspace, result.data);
    return data === null ? fail('Record not found', 404) : playOk(data);
  } catch {
    return fail('Staff access is unavailable', 503);
  }
}
