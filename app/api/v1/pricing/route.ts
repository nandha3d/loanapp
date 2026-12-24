import { planCatalogScope } from '@/lib/planCatalogScope';
import prisma from '@/lib/db';
import { ok, fail } from '@/lib/api/v1-envelope';
import { registrationMonthlyTotals, withStandardVerticalBases } from '@/lib/pricing';
import { parseFeatureKeys } from '@/lib/planFeatures';

export const dynamic = 'force-dynamic';

// Add-ons are bundled into plans (lib/planFeatures.ts) and no longer sold, so the
// catalog is always empty; the key stays so older clients keep parsing.

export async function GET(req: Request) {
  const chits = new URL(req.url).searchParams.get('family') === 'chitfunds';
  try {
    const [plans, modules] = await Promise.all([
      prisma.subscriptionPlanCatalog.findMany({
        where: { isActive: true, ...planCatalogScope(chits ? ['chitfunds'] : null) },
        orderBy: { sortOrder: 'asc' }
      }),
      prisma.modulePriceCatalog.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' }
      })
    ]);

    const available = withStandardVerticalBases(modules);
    const formattedPlans = plans.map(p => ({
      monthlyTotals: registrationMonthlyTotals(p.monthlyPrice, available.map(m => m.module)),
      ...p,
      features: JSON.parse(p.features),
      // Feature keys the plan bundles (lib/planFeatures.ts), as an array for clients.
      includedFeatures: parseFeatureKeys(p.includedFeatures),
    }));

    return ok({
      plans: formattedPlans,
      modules: available,
      addons: [] as never[]
    });
  } catch (err: any) {
    console.error('[PRICING_API_ERROR_V1]', err);
    return fail('Failed to fetch pricing catalog', 500);
  }
}
