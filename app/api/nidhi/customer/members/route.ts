import { z } from 'zod';
import { fail, ok } from '@/lib/api/v1-envelope';
import { nidhiEvidenceHash, nidhiReference } from '@/lib/nidhi/approvalIntent';
import { getNidhiCustomerMembersData } from '@/lib/nidhi/customerMembers';
import { getNidhiCustomerWorkspace } from '@/lib/nidhi/customerWorkspace';
import { getNidhiCustomerProfile } from '@/lib/nidhi/edition';
import { approveNidhiMembership, submitNidhiMembership } from '@/lib/nidhi/membership/members';

const commandSchema = z.discriminatedUnion('command', [
  z.object({
    command: z.literal('submitMembership'),
    customerId: nidhiReference,
    memberNumber: nidhiReference,
    legacyMemberId: z.string().trim().min(1).max(191).optional(),
    dateOfBirth: z.iso.date(),
    introducerMemberId: nidhiReference.optional(),
    evidenceHash: nidhiEvidenceHash,
  }).strict(),
  z.object({
    command: z.literal('approveMembership'),
    memberId: nidhiReference,
    decisionId: nidhiReference,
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

  const search = new URL(request.url).searchParams.get('q') ?? '';
  return withNoStore(ok(await getNidhiCustomerMembersData(result.staff, search)));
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
  if (!parsed.success) return withNoStore(fail('NIDHI_MEMBER_COMMAND_INVALID', 400));

  const reviewer = result.workspace.financialAuthority.reviewer;
  try {
    if (parsed.data.command === 'submitMembership') {
      if (reviewer !== 'maker') return withNoStore(fail('NIDHI_MAKER_AUTHORITY_REQUIRED', 403));
      const { command: _cmd, ...rest } = parsed.data;
      void _cmd;
      const created = await submitNidhiMembership(result.staff, {
        ...rest,
        applicantType: 'individual',
      });
      return withNoStore(ok({ id: created.id, memberNumber: created.memberNumber, membershipStatus: created.membershipStatus }));
    }
    if (reviewer !== 'checker') return withNoStore(fail('NIDHI_CHECKER_AUTHORITY_REQUIRED', 403));
    const approved = await approveNidhiMembership(result.staff, parsed.data.memberId, parsed.data.decisionId);
    return withNoStore(ok({ id: approved.id, memberNumber: approved.memberNumber, membershipStatus: approved.membershipStatus }));
  } catch (err) {
    const code = err instanceof Error ? err.message : 'NIDHI_MEMBER_COMMAND_FAILED';
    return withNoStore(fail(code, code.startsWith('NIDHI_') ? 400 : 500));
  }
}
