import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const baseline = '0c1a856961597d55fd136bc0b8cdef707f36ddd5';
const migrations = [
  '20261203170000_nidhi_policy_governance',
  '20261204110000_nidhi_financial_ledger',
  '20261204120000_nidhi_outbox_claims',
  '20261204130000_nidhi_members_shares',
  '20261204140000_nidhi_deposit_products',
  '20261204150000_nidhi_deposit_accounts',
  '20261204160000_nidhi_recurring_installments',
  '20261205100000_nidhi_accrual_corrections',
];
const schema = 'prisma/schema.prisma';
const require = createRequire(import.meta.url);

async function main() {
  const url = new URL(process.env.NIDHI_LEDGER_TEST_DATABASE_URL ?? '');
  if (url.protocol !== 'mysql:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
      !/^\/nidhi_sandbox_[a-z0-9_]+$/.test(url.pathname) || process.env.NODE_ENV === 'production') {
    throw new Error('Use a fresh loopback nidhi_sandbox_* MySQL database for NIDHI_LEDGER_TEST_DATABASE_URL.');
  }
  if (!process.env.npm_execpath) throw new Error('Run this integration gate with npm run test:ci:nidhi.');
  process.env.DATABASE_URL = url.href;
  const prismaCli = require.resolve('prisma');
  const runPrisma = (...args: string[]) => execFileSync(process.execPath, [prismaCli, ...args], { stdio: 'inherit' });
  // Generate before loading the client, which keeps its engine DLL open on Windows.
  runPrisma('generate', '--schema', schema);
  const { default: prisma } = await import('../lib/db');
  try {
    const [row] = await prisma.$queryRaw<{ count: bigint }[]>`
      SELECT COUNT(*) AS count FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()`;
    if (row?.count !== BigInt(0)) throw new Error('The Nidhi migration test requires an empty database schema.');
  } finally {
    await prisma.$disconnect();
  }

  const priorSchema = execFileSync('git', ['show', `${baseline}:${schema}`], { encoding: 'utf8' });
  const folder = mkdtempSync(join(tmpdir(), 'nidhi-ledger-ci-'));
  const scratch = join(folder, 'schema.prisma');
  try {
    writeFileSync(scratch, priorSchema, 'utf8');
    runPrisma('db', 'push', '--schema', scratch, '--skip-generate');
    for (const migration of migrations) {
      console.log(`Applying ${migration}`);
      const file = `prisma/migrations/${migration}/migration.sql`;
      // Use SQL migrations because schema push alone cannot install immutability triggers.
      runPrisma('db', 'execute', '--schema', schema, '--file', file);
    }
    runPrisma('migrate', 'diff', '--from-schema-datasource', schema, '--to-schema-datamodel', schema, '--exit-code');
    runPrisma('validate', '--schema', schema);
    execFileSync(process.execPath, [process.env.npm_execpath, 'run', 'test:e2e-nidhi-ledger'], {
      stdio: 'inherit',
      env: {
        ...process.env, NODE_ENV: 'test', DEPLOYMENT_EDITION: 'NIDHI_CORE', NIDHI_ENVIRONMENT: 'sandbox',
        NIDHI_TENANT_ID: 'synthetic-ledger-ci', NIDHI_ORIGIN: 'http://127.0.0.1:3000',
      },
    });
  } finally {
    unlinkSync(scratch);
    rmdirSync(folder);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Nidhi migration test failed.');
  process.exitCode = 1;
});
