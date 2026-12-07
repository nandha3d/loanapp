import { z } from 'zod';
import { auth } from '@/lib/auth';
import { fail, ok } from '@/lib/api/v1-envelope';
import { nidhiReference } from '@/lib/nidhi/approvalIntent';
import { grantNidhiFinancialAuthority, revokeNidhiFinancialAuthority } from '@/lib/nidhi/authority';
import { getNidhiEdition, isNidhiStaffScope } from '@/lib/nidhi/edition';
import {
  inviteNidhiStaffMember,
  reissueNidhiStaffInvite,
  toggleNidhiStaffStatus,
  updateNidhiStaffRole,
} from '@/lib/nidhi/staffAdmin';

const roleSchema = z.enum(['superadmin', 'admin', 'agent']);

const commandSchema = z.discriminatedUnion('command', [
  z.object({
    command: z.literal('inviteStaff'),
    name: z.string().trim().min(2).max(80),
    username: z.string().trim().regex(/^[a-z0-9_.-]{3,40}$/i),
    phone: z.string().trim().regex(/^[0-9]{10,15}$/),
    email: z.string().trim().email().optional(),
    role: roleSchema,
    branchId: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('updateStaffRole'),
    targetUserId: nidhiReference,
    role: roleSchema,
    branchId: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('toggleStaffStatus'),
    targetUserId: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('reissueInvite'),
    targetUserId: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('grantFinancialAuthority'),
    targetUserId: nidhiReference,
    authorityRole: z.enum(['maker', 'checker', 'teller']),
    branchId: z.union([z.literal('*'), nidhiReference]),
    reason: z.string().trim().min(2).max(200),
    expiresAt: z.string().trim().max(64).optional(),
    isDelegation: z.boolean().optional(),
  }).strict(),
  z.object({
    command: z.literal('revokeFinancialAuthority'),
    grantId: nidhiReference,
    reason: z.string().trim().min(2).max(200),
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
    return fail('NIDHI_STAFF_ADMIN_FORBIDDEN', 403);
  }

  const parsed = commandSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return fail('NIDHI_STAFF_COMMAND_INVALID', 400);
  }

  const actor = {
    tenantId: user.tenantId,
    appType: user.appType,
    role: user.role,
    userId: user.id,
  };

  try {
    const input = parsed.data;
    if (input.command === 'inviteStaff') {
      return ok(await inviteNidhiStaffMember(actor, input));
    }
    if (input.command === 'updateStaffRole') {
      return ok(await updateNidhiStaffRole(actor, input));
    }
    if (input.command === 'toggleStaffStatus') {
      return ok(await toggleNidhiStaffStatus(actor, input.targetUserId));
    }
    if (input.command === 'grantFinancialAuthority') {
      return ok(await grantNidhiFinancialAuthority(actor, input));
    }
    if (input.command === 'revokeFinancialAuthority') {
      return ok(await revokeNidhiFinancialAuthority(actor, input));
    }
    return ok(await reissueNidhiStaffInvite(actor, input.targetUserId));
  } catch (err) {
    const code = err instanceof Error ? err.message : 'NIDHI_STAFF_COMMAND_FAILED';
    return fail(code, code.startsWith('NIDHI_') ? 400 : 500);
  }
}
