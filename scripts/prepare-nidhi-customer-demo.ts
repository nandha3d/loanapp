import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { PrismaClient } from '@prisma/client';
import { loadValidatedDemoRequest, prepareDemoResources, validateDemoDatabases, validateDemoRegistry } from '../lib/nidhi/demoBootstrap';
import { provisioningRequestId } from '../lib/nidhi/provisioningContract';

const require = createRequire(import.meta.url);

function verifyMigratedTarget(databaseUrl: string) {
  try {
    execFileSync(process.execPath, [
      require.resolve('prisma'), 'migrate', 'diff', '--from-schema-datasource', 'prisma/schema.prisma',
      '--to-schema-datamodel', 'prisma/schema.prisma', '--exit-code',
    ], {
      env: { ...process.env, DATABASE_URL: databaseUrl },
      timeout: 45_000,
      stdio: 'pipe',
    });
  } catch {
    throw new Error('NIDHI_DEMO_TARGET_MIGRATION_CHECK_FAILED');
  }
}

async function main() {
  const requestId = provisioningRequestId.parse(process.argv[2]);
  const {
    NIDHI_DEMO_REGISTRY_DATABASE_URL: registryUrl, NIDHI_DEMO_TARGET_DATABASE_URL: targetUrl,
    NIDHI_DEMO_TARGET_ORIGIN: origin, NIDHI_CONTROL_PLANE_TENANT_ID: tenantId,
    NIDHI_DEMO_HEAD_OFFICE_NAME: headOfficeName,
  } = process.env;
  if (!registryUrl || !targetUrl || !origin || !tenantId || !headOfficeName) throw new Error('NIDHI_DEMO_CONFIGURATION_REQUIRED');
  validateDemoRegistry(registryUrl);
  const registry = new PrismaClient({ datasourceUrl: registryUrl });
  try {
    const request = await loadValidatedDemoRequest(registry, tenantId, requestId);
    const { edition, targetIdentity } = validateDemoDatabases(registryUrl, targetUrl, origin, request.slug);
    verifyMigratedTarget(targetUrl);
    const target = new PrismaClient({ datasourceUrl: targetUrl });
    try {
      console.log(JSON.stringify(await prepareDemoResources(registry, target, tenantId, request, {
        origin: edition.origin, headOfficeName, targetIdentity,
      })));
    } finally {
      await target.$disconnect();
    }
  } finally {
    await registry.$disconnect();
  }
}

main().catch((error: unknown) => {
  const detail = error instanceof Error ? error.message : '';
  console.error(/^NIDHI_[A-Z_]+$/.test(detail) ? detail : 'NIDHI_DEMO_PREPARATION_FAILED');
  process.exitCode = 1;
});
