import { randomUUID } from 'node:crypto';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { fail, ok } from '@/lib/api/v1-envelope';
import prisma from '@/lib/db';
import { nidhiMoney, nidhiReference } from '@/lib/nidhi/approvalIntent';
import { getNidhiCustomerProfile, NIDHI_APP_TYPE } from '@/lib/nidhi/edition';
import {
  getMemberPortalOverview,
  initiateMemberSandboxPayment,
  isMemberPortalSessionRevoked,
  issueMemberPortalToken,
  revokeMemberPortalSession,
  submitMemberGrievance,
  submitMemberServiceRequest,
  verifyMemberPortalToken,
} from '@/lib/nidhi/memberPortal';

export const MEMBER_COOKIE_NAME = 'nidhi_member_session';

const commandSchema = z.discriminatedUnion('command', [
  z.object({
    command: z.literal('login'),
    memberNumber: z.string().trim().min(2).max(64),
    phone: z.string().trim().min(6).max(20),
  }).strict(),
  z.object({ command: z.literal('logout') }).strict(),
  z.object({
    command: z.literal('submitServiceRequest'),
    requestId: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/),
    kind: z.enum(['CONTACT_UPDATE', 'NOMINEE_CHANGE', 'STATEMENT_COPY', 'CLOSURE_REQUEST']),
    details: z.string().trim().min(4).max(255),
  }).strict(),
  z.object({
    command: z.literal('initiatePayment'),
    paymentRef: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/),
    targetRef: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/),
    amount: nidhiMoney,
  }).strict(),
  z.object({
    command: z.literal('submitGrievance'),
    caseId: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/),
    category: z.enum(['STATEMENT', 'PAYMENT', 'SERVICE', 'PRIVACY']),
    description: z.string().trim().min(5).max(500),
    consentGiven: z.boolean().default(true),
  }).strict(),
]);

function withNoStore(res: Response) {
  res.headers.set('Cache-Control', 'private, no-store');
  return res;
}

async function resolveAuthenticatedMember(tenantId: string) {
  const jar = await cookies();
  const raw = jar.get(MEMBER_COOKIE_NAME)?.value;
  if (!raw) return null;
  const session = verifyMemberPortalToken(raw);
  if (!session || session.tenantId !== tenantId) return null;
  if (await isMemberPortalSessionRevoked(tenantId, session.sessionId)) return null;
  return session;
}

export async function GET(request: Request) {
  const profile = getNidhiCustomerProfile();
  if (!profile) return withNoStore(fail('NIDHI_ROUTE_DISABLED', 404));

  const session = await resolveAuthenticatedMember(profile.tenantId);
  if (!session) return withNoStore(fail('NIDHI_MEMBER_UNAUTHENTICATED', 401));

  const requestedId = new URL(request.url).searchParams.get('memberId') ?? undefined;
  try {
    return withNoStore(ok(await getMemberPortalOverview(profile.tenantId, session.memberProfileId, requestedId)));
  } catch (err) {
    const code = err instanceof Error ? err.message : 'NIDHI_MEMBER_PORTAL_FAILED';
    return withNoStore(fail(code, code === 'NIDHI_MEMBER_SCOPE_DENIED' ? 403 : 400));
  }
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

  const parsed = commandSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return withNoStore(fail('NIDHI_MEMBER_COMMAND_INVALID', 400));
  const input = parsed.data;

  if (input.command === 'login') {
    const member = await prisma.nidhiMemberProfile.findFirst({
      where: {
        tenantId: profile.tenantId,
        appType: NIDHI_APP_TYPE,
        memberNumber: input.memberNumber,
        membershipStatus: 'approved',
        customer: { phone: input.phone, status: 'active', deletedAt: null },
      },
      select: { id: true, memberNumber: true },
    });
    if (!member) return withNoStore(fail('NIDHI_MEMBER_AUTH_FAILED', 401));

    const token = issueMemberPortalToken({
      tenantId: profile.tenantId,
      memberProfileId: member.id,
      memberNumber: member.memberNumber,
      sessionId: randomUUID(),
    });
    const res = withNoStore(ok({ authenticated: true, memberNumber: member.memberNumber }));
    res.headers.append(
      'Set-Cookie',
      `${MEMBER_COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=3600`,
    );
    return res;
  }

  const session = await resolveAuthenticatedMember(profile.tenantId);
  if (!session) return withNoStore(fail('NIDHI_MEMBER_UNAUTHENTICATED', 401));

  if (input.command === 'logout') {
    await revokeMemberPortalSession(profile.tenantId, session.sessionId);
    const res = withNoStore(ok({ loggedOut: true }));
    res.headers.append('Set-Cookie', `${MEMBER_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
    return res;
  }

  try {
    if (input.command === 'submitServiceRequest') {
      const { command: _cmd, ...rest } = input;
      return withNoStore(ok(await submitMemberServiceRequest(profile.tenantId, session.memberProfileId, rest)));
    }
    if (input.command === 'initiatePayment') {
      const { command: _cmd, ...rest } = input;
      return withNoStore(
        ok(
          await initiateMemberSandboxPayment(profile.tenantId, session.memberProfileId, {
            ...rest,
            channelApproved: true,
          }),
        ),
      );
    }
    const { command: _cmd, ...rest } = input;
    return withNoStore(ok(await submitMemberGrievance(profile.tenantId, session.memberProfileId, rest)));
  } catch (err) {
    const code = err instanceof Error ? err.message : 'NIDHI_MEMBER_PORTAL_FAILED';
    return withNoStore(fail(code, 400));
  }
}
