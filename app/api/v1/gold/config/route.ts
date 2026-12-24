import { NextRequest } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/db';
import { invalidateTenantCache } from '@/lib/cache/tenantCache';
import { GOLD_SETTING_KEYS } from '@/lib/gold/settings';
import { ok, fail } from '@/lib/api/v1-envelope';
import { requireMobileContext } from '@/lib/api/v1-auth';
import { getGoldConfig } from '@/lib/gold/settings';

// Gold/Silver pledge config (rates, interest %, scheme, processing fee, field
// visibility) — all from per-tenant AppSetting, never hardcoded. Read by the
// web + mobile pledge forms so both stay in sync.
export async function GET(req: NextRequest) {
  const auth = await requireMobileContext(req);
  if (auth.response) return auth.response;
  const config = await getGoldConfig(auth.context.tenantId);
  return ok(config);
}

const decimal = z.number().nonnegative().nullable();
const settings = z.strictObject({
  goldPureRatePerGram: decimal, silverRatePerGram: decimal,
  goldInterestPercent: decimal, silverInterestPercent: decimal,
  interestSchemeMonths: z.int().positive(), processingFeeDefault: z.number().nonnegative(),
  processingFeePercentageBased: z.boolean(), autoRateKaratBased: z.boolean(),
  defaultLtvPercent: z.number().min(0).max(100).nullable(), billPrefix: z.string().trim().max(32),
}).partial();

export async function PATCH(req: NextRequest) {
  const auth = await requireMobileContext(req);
  if (auth.response) return auth.response;
  const { tenantId, appType, role, userId } = auth.context;
  if (appType !== 'goldloan' || !['admin','superadmin','developer'].includes(role)) return fail('Forbidden', 403);
  const parsed = settings.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !Object.keys(parsed.data).length) return fail('Invalid pledge settings', 400);
  const keys = { ...GOLD_SETTING_KEYS, goldPureRatePerGram: GOLD_SETTING_KEYS.goldPureRate, silverRatePerGram: GOLD_SETTING_KEYS.silverRate };
  await prisma.$transaction(async tx => {
    for (const prop of Object.keys(parsed.data).sort() as (keyof typeof parsed.data)[]) {
      const key = keys[prop];
      const value = String(parsed.data[prop] ?? '');
      await tx.appSetting.upsert({ where: { tenantId_key: { tenantId, key } },
        create: { tenantId, key, value, group: 'gold' }, update: { value, group: 'gold' } });
    }
    await tx.auditLog.create({ data: { tenantId, userId, action: 'update', entityType: 'gold_settings',
      entityId: tenantId, newValue: JSON.stringify(parsed.data) } });
  });
  invalidateTenantCache(tenantId);
  return ok(await getGoldConfig(tenantId));
}
