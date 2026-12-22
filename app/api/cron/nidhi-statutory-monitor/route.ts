import { NextResponse } from 'next/server';
import { authorizeNidhiCron } from '@/lib/cronAuth';
import prisma from '@/lib/db';
import { NIDHI_APP_TYPE } from '@/lib/nidhi/edition';
import { runStatutorySourceMonitorForTenant } from '@/lib/nidhi/regulatory/sourceWorkflow';

export const dynamic = 'force-dynamic';

/**
 * P1-R01-H: Periodic statutory source monitor (advisory only).
 * Checks broken URLs, unexpected redirects, TLS errors, content SHA-256 drift,
 * pending professional reviews, and affected policy alerts without ever modifying
 * an approved policy or certifying statutory compliance.
 *
 * SCOPE-9: Deliberate tenant-wide sweep across active Nidhi tenants authenticated
 * via CRON_SECRET bearer token.
 */
export async function GET(req: Request) {
  const denied = authorizeNidhiCron(req);
  if (denied) return denied;

  const activeTenants = await prisma.tenant.findMany({
    where: {
      status: 'active',
      deletedAt: null,
      subscription: {
        status: 'active',
        enabledModules: { contains: NIDHI_APP_TYPE },
      },
    },
    select: { id: true, slug: true },
  });

  const results: Array<{
    tenantId: string;
    slug: string;
    lastRunAt: string | null;
    brokenCount: number;
    redirectCount: number;
    driftCount: number;
    pendingReviewCount: number;
    affectedPoliciesCount: number;
  }> = [];

  for (const tenant of activeTenants) {
    const snap = await runStatutorySourceMonitorForTenant(tenant.id, prisma);
    results.push({
      tenantId: tenant.id,
      slug: tenant.slug,
      lastRunAt: snap.lastRunAt,
      brokenCount: snap.brokenCount,
      redirectCount: snap.redirectCount,
      driftCount: snap.driftCount,
      pendingReviewCount: snap.pendingReviewCount,
      affectedPoliciesCount: snap.affectedPoliciesCount,
    });
  }

  return NextResponse.json({
    ok: true,
    advisoryOnly: true,
    tenantsChecked: results.length,
    results,
  });
}
