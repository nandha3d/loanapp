import { NextRequest } from 'next/server';
import { ok, fail } from '@/lib/api/v1-envelope';
import { resolveActor } from '@/lib/api/dualAuth';
import { getSetting } from '@/lib/tenant';
import { KYC_PROVIDER_CATALOG, runSyntheticKycTest, type KycProviderId } from '@/lib/kyc/providers';

/**
 * GET /api/v1/kyc/providers — Returns multi-provider OKYC catalog with masked
 * configured status ONLY (write-only secrets never returned; ILP-REQ-019).
 * POST /api/v1/kyc/providers — Runs synthetic masked test fixture only
 * (rejects raw 12-digit Aadhaar before egress).
 */
export async function GET(req: NextRequest) {
  const ctx = await resolveActor(req);
  if (!ctx) return fail('Unauthorized', 401);
  if (!['admin', 'superadmin', 'developer'].includes(ctx.role)) return fail('Forbidden', 403);

  try {
    const providers = await Promise.all(
      KYC_PROVIDER_CATALOG.map(async (p) => {
        const [env, clientId, secret] = await Promise.all([
          getSetting(ctx.tenantId, p.settingKeys.environment, 'sandbox'),
          getSetting(ctx.tenantId, p.settingKeys.clientId, ''),
          getSetting(ctx.tenantId, p.settingKeys.clientSecret, ''),
        ]);
        return {
          id: p.id,
          name: p.name,
          status: p.status,
          supportsAadhaarOkyc: p.supportsAadhaarOkyc,
          supportsVideoKyc: p.supportsVideoKyc,
          docsUrl: p.docsUrl,
          environment: env === 'production' ? 'production' : 'sandbox',
          configured: Boolean(clientId && secret),
        };
      }),
    );

    return ok({ providers });
  } catch (e: any) {
    console.error('[/api/v1/kyc/providers GET]', e?.message);
    return fail('Failed to load KYC providers', 500);
  }
}

export async function POST(req: NextRequest) {
  const ctx = await resolveActor(req);
  if (!ctx) return fail('Unauthorized', 401);
  if (!['admin', 'superadmin', 'developer'].includes(ctx.role)) return fail('Forbidden', 403);

  try {
    const body = await req.json();
    const providerId = String(body?.providerId || 'digio') as KycProviderId;
    const sampleToken = String(body?.sampleToken || 'SYNTH-DEMO');
    const result = runSyntheticKycTest(providerId, sampleToken);
    if (!result.ok) return fail(result.error || 'Synthetic test rejected', 400);
    return ok(result);
  } catch (e: any) {
    console.error('[/api/v1/kyc/providers POST]', e?.message);
    return fail('Synthetic KYC test failed', 500);
  }
}
