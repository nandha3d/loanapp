import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import prisma from '@/lib/db';
import { checkRateLimit } from '@/lib/rateLimit';
import { NIDHI_APP_TYPE } from './edition';

export const MEMBER_COOKIE_NAME = 'nidhi_member_session';
export const MEMBER_SESSION_TTL_SECONDS = 3600;
export const memberAccessCode = z.string().trim().regex(/^[A-Za-z0-9_-]{43}$/);
const credentialGroup = 'nidhi_member_portal_credentials';
const revokedGroup = 'nidhi_member_revoked_sessions';
const credentialSchema = z.object({ digest: z.string().regex(/^[a-f0-9]{64}$/), revision: z.uuid(), expiresAt: z.iso.datetime() });
const sessionSchema = z.object({
  tenantId: z.string().min(1),
  memberProfileId: z.string().min(1),
  credentialRevision: z.uuid(),
  sessionId: z.uuid(),
  exp: z.number().int(),
}).strict();
type MemberPortalSession = z.infer<typeof sessionSchema>;

const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const credentialKey = (id: string) => `nidhi_mem_cred:${id}`;
const sessionSecret = () => {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  return secret && Buffer.byteLength(secret) >= 32 ? secret : null;
};

function signSession(payload: string, secret: string) {
  return createHmac('sha256', secret).update('nidhi-member-session:v2:').update(payload).digest();
}

export function issueMemberPortalToken(payload: Omit<MemberPortalSession, 'exp'>, ttlSeconds = MEMBER_SESSION_TTL_SECONDS) {
  const secret = sessionSecret();
  if (!secret) throw new Error('NIDHI_MEMBER_AUTH_UNAVAILABLE');
  const encoded = Buffer.from(JSON.stringify({
    ...payload, exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  })).toString('base64url');
  return `${encoded}.${signSession(encoded, secret).toString('base64url')}`;
}

export function verifyMemberPortalToken(token: string): MemberPortalSession | null {
  const secret = sessionSecret();
  if (!secret || token.length > 2048) return null;
  const [encoded, signature, extra] = token.split('.');
  if (!encoded || !signature || extra !== undefined || !/^[A-Za-z0-9_-]{43}$/.test(signature)) return null;
  const actual = Buffer.from(signature, 'base64url');
  if (actual.toString('base64url') !== signature || !timingSafeEqual(actual, signSession(encoded, secret))) return null;
  try {
    const payload = sessionSchema.parse(JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')));
    return payload.exp > Math.floor(Date.now() / 1000) ? payload : null;
  } catch {
    return null;
  }
}

export function activePortalMemberScope(tenantId: string) {
  return {
    tenantId,
    appType: NIDHI_APP_TYPE,
    membershipStatus: 'approved',
    customer: {
      tenantId, appType: NIDHI_APP_TYPE, status: 'active', deletedAt: null,
      tenant: { status: 'active', deletedAt: null },
    },
  };
}

async function readCredential(tenantId: string, memberId: string) {
  const row = await prisma.appSetting.findUnique({
    where: { tenantId_key: { tenantId, key: credentialKey(memberId) }, group: credentialGroup },
    select: { value: true },
  });
  if (!row) return null;
  try {
    const credential = credentialSchema.parse(JSON.parse(row.value));
    return Date.parse(credential.expiresAt) > Date.now() ? credential : null;
  } catch {
    return null;
  }
}

export async function enrollMemberPortalCredential(tenantId: string, memberNumber: string, expiresAt: Date) {
  if (!sessionSecret() || !(expiresAt.getTime() > Date.now())) throw new Error('NIDHI_MEMBER_AUTH_UNAVAILABLE');
  const member = await prisma.nidhiMemberProfile.findFirst({
    where: { ...activePortalMemberScope(tenantId), memberNumber },
    select: { id: true },
  });
  if (!member) throw new Error('NIDHI_MEMBER_NOT_FOUND');
  const accessCode = randomBytes(32).toString('base64url');
  const key = credentialKey(member.id);
  const value = JSON.stringify({ digest: digest(accessCode), revision: randomUUID(), expiresAt: expiresAt.toISOString() });
  await prisma.appSetting.upsert({
    where: { tenantId_key: { tenantId, key } },
    create: { tenantId, key, value, group: credentialGroup },
    update: { value },
  });
  return { memberNumber, accessCode, expiresAt: expiresAt.toISOString() };
}

export async function revokeMemberPortalCredential(tenantId: string, memberNumber: string) {
  const member = await prisma.nidhiMemberProfile.findFirst({
    where: { tenantId, appType: NIDHI_APP_TYPE, memberNumber },
    select: { id: true },
  });
  if (!member) throw new Error('NIDHI_MEMBER_NOT_FOUND');
  await prisma.appSetting.deleteMany({ where: { tenantId, group: credentialGroup, key: credentialKey(member.id) } });
}

export async function checkMemberLoginLimit(tenantId: string, ip: string, memberNumber?: string) {
  const windowMs = 15 * 60_000;
  const prefix = `nidhi-member:${digest(tenantId)}`;
  const ipLimit = await checkRateLimit(`${prefix}:ip:${digest(ip)}`, { limit: 60, windowMs });
  if (!ipLimit.allowed || memberNumber === undefined) return ipLimit;
  const identity = memberNumber.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
  return checkRateLimit(`${prefix}:member:${digest(identity)}`, { limit: 10, windowMs });
}

export async function authenticateMemberPortal(tenantId: string, memberNumber: string, accessCode: string) {
  const member = await prisma.nidhiMemberProfile.findFirst({
    where: { ...activePortalMemberScope(tenantId), memberNumber },
    select: { id: true, memberNumber: true },
  });
  const credential = member && await readCredential(tenantId, member.id);
  const matches = timingSafeEqual(Buffer.from(digest(accessCode), 'hex'), Buffer.from(credential?.digest ?? '0'.repeat(64), 'hex'));
  if (!matches || !member || !credential) return null;
  const remainingSeconds = Math.floor((Date.parse(credential.expiresAt) - Date.now()) / 1000);
  if (remainingSeconds < 1) return null;
  const maxAge = Math.min(remainingSeconds, MEMBER_SESSION_TTL_SECONDS);
  return {
    memberNumber: member.memberNumber,
    maxAge,
    token: issueMemberPortalToken({
      tenantId, memberProfileId: member.id, sessionId: randomUUID(), credentialRevision: credential.revision,
    }, maxAge),
  };
}

export async function revokeMemberPortalSession(tenantId: string, sessionId: string) {
  const key = `nidhi_mem_rev:${sessionId}`;
  const value = new Date().toISOString();
  await prisma.appSetting.upsert({
    where: { tenantId_key: { tenantId, key } },
    create: { tenantId, key, value, group: revokedGroup },
    update: { value },
  });
}

export async function isMemberPortalSessionRevoked(tenantId: string, sessionId: string) {
  return Boolean(await prisma.appSetting.findUnique({
    where: { tenantId_key: { tenantId, key: `nidhi_mem_rev:${sessionId}` } },
    select: { id: true },
  }));
}

export async function resolveMemberPortalSession(tenantId: string, token: string | undefined) {
  const session = token && verifyMemberPortalToken(token);
  if (!session || session.tenantId !== tenantId) return null;
  const [member, credential, revoked] = await Promise.all([
    prisma.nidhiMemberProfile.findFirst({
      where: { ...activePortalMemberScope(tenantId), id: session.memberProfileId },
      select: { id: true },
    }),
    readCredential(tenantId, session.memberProfileId),
    isMemberPortalSessionRevoked(tenantId, session.sessionId),
  ]);
  return member && credential?.revision === session.credentialRevision && !revoked ? session : null;
}
