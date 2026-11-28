import { createHash, createHmac, randomBytes } from 'node:crypto';
import { compare } from 'bcryptjs';
import { verifySync } from 'otplib';
import prisma from '@/lib/db';
import { loginWindowFailure } from '@/lib/api/v1-auth';
import { fail, ok } from '@/lib/api/v1-envelope';
import { checkRateLimit, getClientIp, loginUserKey, routeKey } from '@/lib/rateLimit';
import { isPlayStaffRole, playPolicy } from './policy';

const sessionLifetimeMs = 15 * 60 * 1000;
const tokenPrefix = 'play_staff_';

function digest(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

export function isPlayStaffEnabled() {
  return process.env.PLAY_STAFF_ENABLED === 'true';
}

export function playOk<T>(data: T) {
  const response = ok(data);
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

export async function loginPlayStaff(
  request: Request,
  input: { organisation: string; username: string; password: string; code?: string },
) {
  const [ip, account] = await Promise.all([
    checkRateLimit(routeKey('play-staff-login', getClientIp(request)), { limit: 20, windowMs: sessionLifetimeMs }),
    checkRateLimit(loginUserKey(`play-staff:${digest(`${input.organisation}\0${input.username}`)}`), {
      limit: 8, windowMs: sessionLifetimeMs,
    }),
  ]);
  if (!ip.allowed || !account.allowed) return fail('Too many attempts', 429);

  const tenants = await prisma.tenant.findMany({
    where: {
      OR: [{ slug: input.organisation }, { customDomain: input.organisation }],
      status: 'active',
      deletedAt: null,
    },
    select: { id: true },
    take: 2,
  });
  if (tenants.length !== 1) return fail('Invalid credentials', 401);
  const user = await prisma.user.findFirst({
    where: { tenantId: tenants[0].id, username: input.username, status: 'active', deletedAt: null },
    select: {
      id: true, tenantId: true, role: true, passwordHash: true, totpSecret: true,
      updatedAt: true, allowedLoginStart: true, allowedLoginEnd: true,
    },
  });
  if (!user?.passwordHash || !isPlayStaffRole(user.role) || !await compare(input.password, user.passwordHash)) {
    return fail('Invalid credentials', 401);
  }
  const windowFailure = loginWindowFailure(user);
  if (windowFailure) return windowFailure;
  if (user.totpSecret) {
    if (!input.code) return playOk({ requiresTotp: true });
    if (!verifySync({ token: input.code, secret: user.totpSecret }).valid) {
      return fail('Invalid credentials', 401);
    }
    const proof = createHmac('sha256', user.totpSecret).update(input.code).digest('hex');
    const attempt = await checkRateLimit(routeKey('play-staff-totp-proof', `${user.id}:${proof}`), {
      limit: 1, windowMs: 120_000,
    });
    if (!attempt.allowed) return fail('Invalid credentials', 401);
  }

  const token = tokenPrefix + randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + sessionLifetimeMs);
  await prisma.playStaffSession.create({
    data: {
      tokenHash: digest(token), tenantId: user.tenantId, userId: user.id, expiresAt,
      accountVersion: user.updatedAt, policyVersion: playPolicy.version,
    },
  });
  return playOk({ token, expiresAt, policyVersion: playPolicy.version });
}

export function playTokenHash(request: Request) {
  const bearer = request.headers.get('authorization');
  if (!bearer?.startsWith(`Bearer ${tokenPrefix}`)) return null;
  const token = bearer.slice('Bearer '.length);
  return /^[a-f0-9]{64}$/.test(token.slice(tokenPrefix.length)) ? digest(token) : null;
}

export async function getPlayStaffAccount(request: Request) {
  const tokenHash = playTokenHash(request);
  if (!isPlayStaffEnabled() || !tokenHash) return null;
  const session = await prisma.playStaffSession.findUnique({ where: { tokenHash } });
  if (!session || session.revokedAt || session.expiresAt <= new Date() ||
      session.policyVersion !== playPolicy.version) return null;

  const account = await prisma.user.findFirst({
    where: { id: session.userId, tenantId: session.tenantId, status: 'active', deletedAt: null },
    select: {
      id: true, tenantId: true, branchId: true, appType: true, name: true, role: true, updatedAt: true,
      customRoleId: true, staffPermissions: true, allowedLoginStart: true, allowedLoginEnd: true,
      tenant: { select: { name: true, slug: true, status: true, deletedAt: true } },
    },
  });
  if (!account || !isPlayStaffRole(account.role) || account.tenant.status !== 'active' ||
      account.tenant.deletedAt || account.updatedAt.getTime() !== session.accountVersion.getTime() ||
      loginWindowFailure(account)) return null;

  const tenantHeader = request.headers.get('x-tenant-slug');
  if (tenantHeader !== null && tenantHeader !== account.tenant.slug) return null;
  return account;
}

export type PlayStaffAccount = NonNullable<Awaited<ReturnType<typeof getPlayStaffAccount>>>;

export async function logoutPlayStaff(request: Request) {
  const tokenHash = playTokenHash(request);
  if (!tokenHash) return;
  const session = await prisma.playStaffSession.findUnique({
    where: { tokenHash }, select: { tenantId: true, userId: true },
  });
  if (session) {
    await prisma.playStaffSession.updateMany({
      where: { tokenHash, ...session, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}
