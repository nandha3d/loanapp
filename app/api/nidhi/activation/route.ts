import { z } from 'zod';
import { auth } from '@/lib/auth';
import { fail, ok } from '@/lib/api/v1-envelope';
import { nidhiReference } from '@/lib/nidhi/approvalIntent';
import {
  createSandboxBranch,
  onboardNidhiFirstAdmin,
  registerNidhiCustomerBlueprint,
  runEnsureCoaAndPeriod,
  updateNidhiCommercialSubscription,
} from '@/lib/nidhi/activation';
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
  z.object({
    command: z.literal('updateCommercialSubscription'),
    plan: z.string().trim().min(2).max(40),
    status: z.enum(['active', 'trial', 'suspended']),
    premiumAccountingEnabled: z.boolean(),
    maxBranches: z.number().int().positive().max(500),
    maxAgents: z.number().int().positive().max(5000),
    maxActiveLoans: z.number().int().positive().max(1_000_000),
    billingCycle: z.enum(['monthly', 'yearly']),
  }).strict(),
  z.object({
    command: z.literal('registerCustomerBlueprint'),
    legalName: z.string().trim().min(2).max(120),
    tenantSlug: z.string().trim().regex(/^[a-z0-9][a-z0-9_-]{2,40}$/i),
    origin: z.string().trim().url(),
    plan: z.string().trim().min(2).max(40),
    branchName: z.string().trim().min(2).max(80),
    branchCode: z.string().trim().regex(/^[a-z0-9_-]{2,16}$/i),
    firstAdminName: z.string().trim().min(2).max(80),
    firstAdminUsername: z.string().trim().regex(/^[a-z0-9_.-]{3,40}$/i),
    firstAdminEmail: z.string().trim().email().optional(),
  }).strict(),
  z.object({
    command: z.literal('onboardFirstAdmin'),
    name: z.string().trim().min(2).max(80),
    username: z.string().trim().regex(/^[a-z0-9_.-]{3,40}$/i),
    phone: z.string().trim().regex(/^[0-9]{10,15}$/),
    email: z.string().trim().email().optional(),
    branchId: nidhiReference,
    grantCheckerAuthority: z.boolean().optional(),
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
    const input = parsed.data;
    if (input.command === 'createSandboxBranch') {
      return ok(await createSandboxBranch(actor, input));
    }
    if (input.command === 'updateCommercialSubscription') {
      return ok(await updateNidhiCommercialSubscription(actor, input));
    }
    if (input.command === 'registerCustomerBlueprint') {
      return ok(await registerNidhiCustomerBlueprint(actor, input));
    }
    if (input.command === 'onboardFirstAdmin') {
      return ok(await onboardNidhiFirstAdmin(actor, input));
    }
    return ok(await runEnsureCoaAndPeriod(actor));
  } catch (err) {
    const code = err instanceof Error ? err.message : 'NIDHI_ACTIVATION_FAILED';
    return fail(code, code.startsWith('NIDHI_') ? 400 : 500);
  }
}
