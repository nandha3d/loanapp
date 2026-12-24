import { NextRequest } from 'next/server';
import prisma from '@/lib/db';
import { ok, fail } from '@/lib/api/v1-envelope';
import { requireMobileContext } from '@/lib/api/v1-auth';
import { trackingPolicy } from '@/lib/gps/policy';
import { trackingLease } from '@/lib/gps/duty';
import { prepareBatch } from '@/lib/gps/batch';

export async function GET(req: NextRequest) {
  const auth = await requireMobileContext(req);
  if (auth.response) return auth.response;
  const policy = await trackingPolicy(auth.context);
  if (!policy) return fail('Forbidden', 403);
  return ok({ owner: policy.owner, userId: auth.context.userId, leaseMs: trackingLease(new Date(), policy.onDuty) });
}

export async function POST(req: NextRequest) {
  const auth = await requireMobileContext(req);
  if (auth.response) return auth.response;
  const ctx = auth.context;
  const policy = await trackingPolicy(ctx);
  if (!policy) return fail('Forbidden', 403);
  const body = await req.json().catch(() => null);
  if (!body) return fail('Invalid request', 400);
  if (body.owner !== undefined && body.owner !== policy.owner) return fail('Forbidden', 403);
  const now = new Date();
  if (!policy.onDuty(now)) return fail('Forbidden', 403);
  const raw = Array.isArray(body.pings) ? body.pings : [body];
  const { rows, rejected } = prepareBatch(raw, policy.owner, policy.onDuty, now);
  if (!rows.length && !body.owner) return fail('No valid pings', 400);
  try {
    const data = rows.map(row => ({
      ...row, tenantId: ctx.tenantId, agentId: ctx.userId, branchId: ctx.branchId,
    }));
    if (data.length) await prisma.agentLocationPing.createMany({ data, skipDuplicates: true });
    return ok({ accepted: data.length, rejected });
  } catch {
    return fail('GPS ping failed', 500);
  }
}
