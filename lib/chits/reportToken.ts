import { createHmac, timingSafeEqual } from 'node:crypto';

export interface ChitReportTokenPayload {
  purpose: 'chit_period_report';
  tenantId: string;
  groupId: string;
  auctionId: string;
  lang: string;
  exp: number;
}

function resolveReportSecret(secretOverride?: string): string {
  const s =
    secretOverride ??
    process.env.NEXTAUTH_SECRET ??
    process.env.AUTH_SECRET ??
    (process.env.NODE_ENV !== 'production' ? 'dev-chit-report-secret-32-chars-min' : '');
  if (!s || s.length < 16) {
    throw new Error('NEXTAUTH_SECRET or AUTH_SECRET is required to sign chit report links.');
  }
  return s;
}

export function createChitReportToken(
  input: {
    tenantId: string;
    groupId: string;
    auctionId: string;
    lang?: string;
    ttlHours?: number;
  },
  secretOverride?: string,
): string {
  const ttlMs = Math.max(1, input.ttlHours ?? 24) * 60 * 60 * 1000;
  const payload: ChitReportTokenPayload = {
    purpose: 'chit_period_report',
    tenantId: input.tenantId,
    groupId: input.groupId,
    auctionId: input.auctionId,
    lang: input.lang || 'en',
    exp: Date.now() + ttlMs,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = createHmac('sha256', resolveReportSecret(secretOverride))
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyChitReportToken(
  token: string | null | undefined,
  expectedGroupId?: string,
  expectedAuctionId?: string,
  secretOverride?: string,
): ChitReportTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const dot = token.indexOf('.');
  if (dot <= 0) return null;
  const encoded = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!encoded || !sig) return null;

  try {
    const expectedSig = createHmac('sha256', resolveReportSecret(secretOverride))
      .update(encoded)
      .digest('base64url');
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as ChitReportTokenPayload;
    if (payload.purpose !== 'chit_period_report') return null;
    if (!payload.tenantId || !payload.groupId || !payload.auctionId || !payload.exp) return null;
    if (Date.now() > payload.exp) return null;
    if (expectedGroupId && payload.groupId !== expectedGroupId) return null;
    if (expectedAuctionId && payload.auctionId !== expectedAuctionId) return null;
    return payload;
  } catch {
    return null;
  }
}
