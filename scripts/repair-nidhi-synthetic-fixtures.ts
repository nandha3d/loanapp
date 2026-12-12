import prisma from '../lib/db';
import { repairNidhiSyntheticFixtures } from '../lib/nidhi/syntheticFixtureRepair';

async function main() {
  const apply = process.argv.includes('--apply');
  const tenantArg = process.argv.find((arg) => arg.startsWith('--tenant='));
  const tenantId = tenantArg ? tenantArg.slice('--tenant='.length).trim() : undefined;
  const report = await repairNidhiSyntheticFixtures({ prisma, apply, tenantId });
  console.log(JSON.stringify(report, null, 2));
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : 'NIDHI_FIXTURE_REPAIR_FAILED');
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
