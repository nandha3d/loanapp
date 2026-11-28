import { fail } from '@/lib/api/v1-envelope';
import { playPolicy } from '@/lib/playStaff/policy';
import { getPlayStaffAccount, playOk } from '@/lib/playStaff/session';
import { getPlayWorkspaces } from '@/lib/playStaff/workspaces';

export async function GET(request: Request) {
  try {
    const account = await getPlayStaffAccount(request);
    if (!account) return fail('Unauthorized', 401);
    return playOk({
      policyVersion: playPolicy.version,
      organisation: account.tenant.name,
      tenantSlug: account.tenant.slug,
      staffName: account.name,
      role: account.role,
      workspaces: await getPlayWorkspaces(account),
    });
  } catch {
    return fail('Staff access is unavailable', 503);
  }
}
