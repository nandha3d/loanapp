import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const require = createRequire(import.meta.url);

function parseEnvFile(filePath) {
  if (!existsSync(filePath)) return {};
  const result = {};
  for (const line of readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    result[key] = value;
  }
  return result;
}

const baseEnv = parseEnvFile('.env');
const nidhiEnv = parseEnvFile('.env.nidhi');
if (!Object.keys(nidhiEnv).length) {
  console.error('Missing .env.nidhi configuration file.');
  process.exit(1);
}

const [action = 'dev', ...rest] = process.argv.slice(2);
const defaultNodeEnv = action === 'start' ? 'production' : 'development';

const childEnv = {
  ...baseEnv,
  ...process.env,
  ...nidhiEnv,
  NODE_ENV: process.env.NODE_ENV || nidhiEnv.NODE_ENV || defaultNodeEnv,
};

const port = String(childEnv.PORT || '3100');

function ensurePrismaClientCurrent() {
  const schemaPath = join('prisma', 'schema.prisma');
  const clientDir = join('node_modules', '.prisma', 'client');
  const generatedSchemaPath = join(clientDir, 'schema.prisma');
  const generatedIndexPath = join(clientDir, 'index.js');
  const hashMarkerPath = join(clientDir, '.nidhi-schema-sha256');

  if (!existsSync(schemaPath)) return;
  const schemaText = readFileSync(schemaPath, 'utf8').replace(/\r\n/g, '\n');
  const schemaHash = createHash('sha256').update(schemaText).digest('hex');

  let needsGenerate = !existsSync(generatedSchemaPath) || !existsSync(generatedIndexPath);
  if (!needsGenerate) {
    const generatedText = readFileSync(generatedSchemaPath, 'utf8');
    const modelNames = [...schemaText.matchAll(/^model\s+(\w+)\s*\{/gm)].map((m) => m[1]);
    const hasAllModels = modelNames.every((name) => new RegExp(`^model\\s+${name}\\s*\\{`, 'm').test(generatedText));
    const markerHash = existsSync(hashMarkerPath) ? readFileSync(hashMarkerPath, 'utf8').trim() : '';
    if (!hasAllModels || markerHash !== schemaHash) {
      needsGenerate = true;
    }
  }

  if (!needsGenerate) return;

  console.log('[nidhi] Prisma Client is out of date for prisma/schema.prisma; regenerating...');
  const res = spawnSync(process.execPath, [require.resolve('prisma'), 'generate'], {
    stdio: 'inherit',
    env: childEnv,
  });
  if (res.status !== 0) {
    console.error('[nidhi] Failed to regenerate Prisma Client. Stop any running dev server locking query_engine-windows.dll.node and retry.');
    process.exit(res.status ?? 1);
  }
  try {
    writeFileSync(hashMarkerPath, `${schemaHash}\n`);
  } catch {
    // non-fatal marker write
  }
}

function run(bin, args, extraEnv = {}) {
  const res = spawnSync(process.execPath, [bin, ...args], {
    stdio: 'inherit',
    env: { ...childEnv, ...extraEnv },
  });
  process.exit(res.status ?? 1);
}

if (action === 'dev' || action === 'start') {
  ensurePrismaClientCurrent();
  const distDir = '.next-nidhi-local';
  mkdirSync(distDir, { recursive: true });
  const testTsconfig = join(distDir, 'tsconfig.json');
  writeFileSync(testTsconfig, JSON.stringify({ extends: '../tsconfig.json' }, null, 2) + '\n');
  const nextBin = require.resolve('next/dist/bin/next');
  const nextArgs = action === 'dev'
    ? ['dev', '--webpack', '-p', port, '-H', '127.0.0.1', ...rest]
    : ['start', '-p', port, '-H', '127.0.0.1', ...rest];
  run(nextBin, nextArgs, {
    NEXT_DIST_DIR: distDir,
    NEXT_TEST_TSCONFIG: testTsconfig,
  });
} else if (action === 'provision') {
  ensurePrismaClientCurrent();
  run(require.resolve('tsx/cli'), ['scripts/provision-nidhi-sandbox.ts', '--customer-workspace', ...rest], {
    NIDHI_SKIP_PRISMA_GENERATE: childEnv.NIDHI_SKIP_PRISMA_GENERATE || '1',
  });
} else if (action === 'seed') {
  ensurePrismaClientCurrent();
  run(require.resolve('tsx/cli'), ['scripts/seed-nidhi-hosted-demo.ts', '--local', ...rest]);
} else if (action === 'migrate-trial') {
  ensurePrismaClientCurrent();
  run(require.resolve('tsx/cli'), ['scripts/migrate-nidhi-trial-data.ts', ...rest]);
} else if (action === 'prisma') {
  run(require.resolve('prisma'), rest);
} else {
  console.error(`Unknown action "${action}". Expected: dev | start | provision | seed | migrate-trial | prisma`);
  process.exit(1);
}
