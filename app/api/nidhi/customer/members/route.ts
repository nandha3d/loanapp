import { z } from 'zod';
import { fail, ok } from '@/lib/api/v1-envelope';
import { nidhiEvidenceHash, nidhiMoney, nidhiReference } from '@/lib/nidhi/approvalIntent';
import { getNidhiCustomerMemberDetail, getNidhiCustomerMembersData } from '@/lib/nidhi/customerMembers';
import { assertNidhiCustomerMutationAllowed, getNidhiCustomerWorkspace } from '@/lib/nidhi/customerWorkspace';
import { getNidhiCustomerProfile } from '@/lib/nidhi/edition';
import { approveNidhiMembership, submitNidhiMembership } from '@/lib/nidhi/membership/members';
import { proposeNidhiNominees, verifyNidhiNominees } from '@/lib/nidhi/membership/nominees';
import { executeNidhiMemberExit } from '@/lib/nidhi/membership/shareLifecycle';

const commandSchema = z.discriminatedUnion('command', [
  z.object({
    command: z.literal('getMemberDetail'),
    memberId: nidhiReference,
  }).strict(),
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
  z.object({
    command: z.literal('proposeNominees'),
    memberProfileId: nidhiReference,
    revision: nidhiReference,
    effectiveFrom: z.iso.date(),
    evidenceHash: nidhiEvidenceHash,
    nominees: z.array(
      z.object({
        nomineeRef: nidhiReference,
        relationship: nidhiReference,
        sharePct: nidhiMoney,
        minor: z.boolean(),
        guardianRef: nidhiReference.optional(),
      }).strict(),
    ).min(1).max(100),
  }).strict(),
  z.object({
    command: z.literal('verifyNominees'),
    memberProfileId: nidhiReference,
    revision: nidhiReference,
    decisionId: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('executeMemberExit'),
    memberProfileId: nidhiReference,
    requestKey: nidhiReference,
    exitType: z.enum(['VOLUNTARY_EXIT', 'DECEASED_TRANSMISSION']),
    claimantName: z.string().trim().min(2).max(191).optional(),
    evidenceHash: nidhiEvidenceHash,
    decisionId: nidhiReference,
  }).strict(),
]);

const MAKER_COMMANDS = new Set(['submitMembership', 'proposeNominees']);
const CHECKER_COMMANDS = new Set(['approveMembership', 'verifyNominees', 'executeMemberExit']);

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
  try {
    await assertNidhiCustomerMutationAllowed(result, parsed.data.command);
  } catch {
    return withNoStore(fail('NIDHI_DEMO_READ_ONLY', 403));
  }

  const reviewer = result.workspace.financialAuthority.reviewer;
  const input = parsed.data;
  if (MAKER_COMMANDS.has(input.command) && reviewer !== 'maker') {
    return withNoStore(fail('NIDHI_MAKER_AUTHORITY_REQUIRED', 403));
  }
  if (CHECKER_COMMANDS.has(input.command) && reviewer !== 'checker') {
    return withNoStore(fail('NIDHI_CHECKER_AUTHORITY_REQUIRED', 403));
  }

  try {
    if (input.command === 'getMemberDetail') {
      return withNoStore(ok(await getNidhiCustomerMemberDetail(result.staff, input.memberId)));
    }
    if (input.command === 'submitMembership') {
      const { command: _cmd, ...rest } = input;
      void _cmd;
      const created = await submitNidhiMembership(result.staff, {
        ...rest,
        applicantType: 'individual',
      });
      return withNoStore(ok({ id: created.id, memberNumber: created.memberNumber, membershipStatus: created.membershipStatus }));
    }
    if (input.command === 'approveMembership') {
      const approved = await approveNidhiMembership(result.staff, input.memberId, input.decisionId);
      return withNoStore(ok({ id: approved.id, memberNumber: approved.memberNumber, membershipStatus: approved.membershipStatus }));
    }
    if (input.command === 'proposeNominees') {
      const { command: _cmd, memberProfileId, ...rest } = input;
      void _cmd;
      const rows = await proposeNidhiNominees(result.staff, memberProfileId, rest);
      return withNoStore(ok({ revision: rows[0]?.revision ?? rest.revision, count: rows.length }));
    }
    if (input.command === 'verifyNominees') {
      const rows = await verifyNidhiNominees(result.staff, input.memberProfileId, input.revision, input.decisionId);
      return withNoStore(ok({ revision: input.revision, verifiedCount: rows.length }));
    }
    const { command: _cmd, ...exitRest } = input;
    void _cmd;
    const exit = await executeNidhiMemberExit(result.staff, exitRest);
    return withNoStore(ok({ id: exit.id, status: exit.status }));
  } catch (err) {
    const code = err instanceof Error ? err.message : 'NIDHI_MEMBER_COMMAND_FAILED';
    return withNoStore(fail(code, code.startsWith('NIDHI_') ? 400 : 500));
  }
}
