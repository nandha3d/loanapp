import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import prisma from '../lib/db';
import { getNidhiHostedProfile } from '../lib/nidhi/edition';

const baselineSha256 = '5504ea5a3fcc546d2313e34c733754fc2bd0248104b617684bdde4d2316ef14a';
const firstMigration = '20261203170000_nidhi_policy_governance';
const schema = 'prisma/schema.prisma';
const prismaCli = createRequire(import.meta.url).resolve('prisma');

function option(name: string) {
  return process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
}

async function main() {
  const profile = getNidhiHostedProfile();
  const baselineFile = option('baseline');
  if (!profile || option('confirm-tenant') !== profile.tenantId || !baselineFile) {
    throw new Error('A hosted profile, exact tenant confirmation and pinned baseline file are required.');
  }
  const baseline = readFileSync(baselineFile);
  if (createHash('sha256').update(baseline).digest('hex') !== baselineSha256) {
    throw new Error('The Nidhi baseline schema checksum did not match.');
  }
  const [tables] = await prisma.$queryRaw<{ count: bigint }[]>`
    SELECT COUNT(*) AS count FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()`;
  if (!tables || tables.count !== BigInt(0)) throw new Error('Nidhi bootstrap requires an empty dedicated schema.');
  await prisma.$disconnect();

  const migrations = readdirSync('prisma/migrations', { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && /^\d{14}_nidhi_[a-z0-9_]+$/.test(entry.name) && entry.name >= firstMigration)
    .map(({ name }) => name)
    .sort();
  if (migrations[0] !== firstMigration) throw new Error('Nidhi policy migrations are missing.');
  const runPrisma = (...args: string[]) => execFileSync(process.execPath, [prismaCli, ...args], { stdio: 'inherit' });
  const runDir = mkdtempSync(join(tmpdir(), 'nidhi-hosted-bootstrap-'));
  try {
    const baselineSql = join(runDir, 'baseline.sql');
    writeFileSync(baselineSql, execFileSync(process.execPath, [
      prismaCli, 'migrate', 'diff', '--from-empty', '--to-schema-datamodel', baselineFile, '--script',
    ]));
    runPrisma('db', 'execute', '--schema', schema, '--file', baselineSql);
    for (const name of migrations) {
      console.log(`Applying ${name}`);
      runPrisma('db', 'execute', '--schema', schema, '--file', join('prisma/migrations', name, 'migration.sql'));
    }
    runPrisma('migrate', 'diff', '--from-schema-datasource', schema, '--to-schema-datamodel', schema, '--exit-code');
    const [triggers] = await prisma.$queryRaw<{ count: bigint }[]>`
      SELECT COUNT(*) AS count FROM information_schema.TRIGGERS
      WHERE TRIGGER_SCHEMA = DATABASE() AND TRIGGER_NAME IN ('nidhi_event_no_update', 'nidhi_event_no_delete')`;
    if (triggers?.count !== BigInt(2)) throw new Error('Nidhi ledger immutability triggers are missing.');
    console.log(`Verified dedicated Nidhi schema after ${migrations.length} migrations.`);
  } finally {
    rmSync(runDir, { recursive: true, force: true });
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Hosted schema bootstrap failed.');
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
