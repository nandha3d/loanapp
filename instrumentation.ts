/**
 * Next.js instrumentation hook (runs once per server start).
 * Used to validate critical env vars at boot (SEC-03, SEC-04, INFRA-11).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { validateEnv } = await import('./lib/env');
    validateEnv();
    const { getNidhiEdition } = await import('./lib/nidhi/edition');
    const edition = getNidhiEdition();
    if (edition && process.env.NEXT_PHASE !== 'phase-production-build') {
      const { default: prisma } = await import('./lib/db');
      const tenants = await prisma.tenant.findMany({
        select: { id: true, status: true, deletedAt: true },
        take: 2,
      });
      if (tenants.length !== 1 || tenants[0].id !== edition.tenantId || tenants[0].status !== 'active' || tenants[0].deletedAt) {
        throw new Error('NIDHI_SANDBOX_TENANT_MISMATCH');
      }
    }
  }
}
