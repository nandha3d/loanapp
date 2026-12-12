import prisma from '../lib/db';
import { repairNidhiSyntheticFixtures } from '../lib/nidhi/syntheticFixtureRepair';

function argValue(prefix: string): string | undefined {
  const match = process.argv.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length).trim() : undefined;
}

async function main() {
  const apply = process.argv.includes('--apply');
  const tenantId = argValue('--tenant=');
  const approvalRef = argValue('--approval-ref=');
  const backupRef = argValue('--backup-ref=');
  const actorId = argValue('--actor=');

  const report = await repairNidhiSyntheticFixtures({
    prisma,
    apply,
    tenantId,
    approvalRef,
    backupRef,
    actorId,
  });
  console.log(JSON.stringify(report, null, 2));
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : 'NIDHI_FIXTURE_REPAIR_FAILED');
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
