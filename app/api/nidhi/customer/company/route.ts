import { z } from 'zod';
import { fail, ok } from '@/lib/api/v1-envelope';
import { createSandboxBranch } from '@/lib/nidhi/activation';
import { getNidhiCompanyAdminWorkspace, updateNidhiCompanyProfile } from '@/lib/nidhi/customerAdmin';
import { assertNidhiCustomerMutationAllowed, getNidhiCustomerWorkspace } from '@/lib/nidhi/customerWorkspace';
import { getNidhiCustomerProfile } from '@/lib/nidhi/edition';

const commandSchema = z.discriminatedUnion('command', [
  z.object({
    command: z.literal('updateCompanyProfile'),
    legalName: z.string().trim().min(2).max(120),
    registrationNumber: z.string().trim().max(80).optional(),
    address: z.string().trim().max(240).optional(),
    supportEmail: z.string().trim().email().or(z.literal('')).optional(),
    supportPhone: z.string().trim().max(24).optional(),
    timezone: z.string().trim().min(2).max(60).optional(),
    fiscalYearStartMonth: z.number().int().min(1).max(12),
  }).strict(),
  z.object({
    command: z.literal('createBranch'),
    name: z.string().trim().min(2).max(80),
    code: z.string().trim().regex(/^[A-Za-z0-9_-]{2,16}$/),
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
  if (!result.workspace.capabilities.adminCompany || result.staff.role !== 'superadmin') return withNoStore(fail('NIDHI_STAFF_ADMIN_FORBIDDEN', 403));

  const data = await getNidhiCompanyAdminWorkspace(result.staff);
  return withNoStore(ok(data));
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
  if (!result.workspace.capabilities.adminCompany || result.staff.role !== 'superadmin') return withNoStore(fail('NIDHI_STAFF_ADMIN_FORBIDDEN', 403));

  const parsed = commandSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return withNoStore(fail('NIDHI_COMPANY_COMMAND_INVALID', 400));
  try {
    await assertNidhiCustomerMutationAllowed(result, parsed.data.command);
  } catch {
    return withNoStore(fail('NIDHI_DEMO_READ_ONLY', 403));
  }

  try {
    if (parsed.data.command === 'updateCompanyProfile') {
      return withNoStore(ok(await updateNidhiCompanyProfile(result.staff, parsed.data)));
    }
    return withNoStore(ok(await createSandboxBranch(result.staff, { name: parsed.data.name, code: parsed.data.code })));
  } catch (err) {
    const code = err instanceof Error ? err.message : 'NIDHI_COMPANY_COMMAND_FAILED';
    return withNoStore(fail(code, code.startsWith('NIDHI_') ? 400 : 500));
  }
}
