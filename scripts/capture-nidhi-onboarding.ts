import { execFile as runFile, spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { constants } from 'node:fs';
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import mysql from 'mysql2/promise';
import { NIDHI_CUSTOMER_CONTEXT_PATH } from '../lib/nidhi/edition';
import { onboardingScreens } from './nidhi-onboarding-screens';

const execFile = promisify(runFile);
const require = createRequire(import.meta.url);
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const usernames = { maker: 'demo_maker', checker: 'demo_checker', teller: 'demo_teller', viewer: 'demo_viewer' };

function loopbackDatabase() {
  const url = new URL(process.env.NIDHI_SCREENSHOT_MYSQL_URL ?? process.env.DATABASE_URL ?? '');
  if (url.protocol !== 'mysql:' || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    throw new Error('NIDHI_SCREENSHOT_MYSQL_URL must be a loopback MySQL URL');
  }
  if (url.hostname === 'localhost') url.hostname = '127.0.0.1';
  url.pathname = '/';
  return url;
}

async function playwrightCommand() {
  if (process.platform !== 'win32') return ['playwright-cli'];
  const { stdout } = await execFile('where.exe', ['playwright-cli.cmd'], { windowsHide: true });
  for (const command of stdout.trim().split(/\r?\n/)) {
    const entry = join(dirname(command), 'node_modules', '@playwright', 'cli', 'playwright-cli.js');
    if (await access(entry, constants.R_OK).then(() => true, () => false)) return [process.execPath, entry];
  }
  throw new Error('Install @playwright/cli on PATH before capturing Nidhi screens');
}

async function localPort() {
  const socket = createServer();
  await new Promise<void>((ready, fail) => socket.once('error', fail).listen(0, '127.0.0.1', ready));
  const address = socket.address();
  await new Promise<void>((done, fail) => socket.close(error => error ? fail(error) : done()));
  if (!address || typeof address === 'string') throw new Error('Unable to allocate a local port');
  return address.port;
}

function escapeHtml(text: string) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

async function main() {
  if (!process.env.NIDHI_SCREENSHOT_MYSQL_URL && !process.env.DATABASE_URL) {
    process.loadEnvFile(join(root, '.env.local'));
  }
  const dbUrl = loopbackDatabase();
  const [cli, ...cliPrefix] = await playwrightCommand();
  await execFile(cli, [...cliPrefix, '--version'], { timeout: 10_000, windowsHide: true });
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 2 || args[0] !== '--output')) {
    throw new Error('Usage: npm run nidhi:onboarding-screenshots -- --output <new directory>');
  }
  const randomId = randomBytes(8).toString('hex');
  const schema = `nidhi_sandbox_capture_${randomId}`;
  const session = `nidhi-capture-${randomId}`;
  const output = resolve(root, args[1] ?? `test-results/nidhi-onboarding-${randomId}`);
  await mkdir(dirname(output), { recursive: true });
  await mkdir(output);
  const scratch = await mkdtemp(join(tmpdir(), 'nidhi-onboarding-'));
  const dist = await mkdtemp(join(root, '.next-nidhi-capture-'));
  const port = await localPort();
  const origin = `http://127.0.0.1:${port}`;
  const password = `Capture-${randomBytes(24).toString('hex')}!`;
  const secret = randomBytes(32).toString('hex');
  const db = await mysql.createConnection(dbUrl.href);
  let created = false;
  let browserOpened = false;
  let server: ReturnType<typeof spawn> | undefined;
  const cliRun = (parameters: string[], timeout = 30_000) => execFile(cli, [...cliPrefix, `-s=${session}`, ...parameters], {
    cwd: scratch, timeout, maxBuffer: 5_000_000, windowsHide: true,
  });

  try {
    await db.query('CREATE DATABASE ?? CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci', [schema]);
    created = true;
    dbUrl.pathname = `/${schema}`;
    const env: NodeJS.ProcessEnv = {
      ...process.env, NODE_ENV: 'development', DATABASE_URL: dbUrl.href,
      DEPLOYMENT_EDITION: 'NIDHI_CORE', NIDHI_ENVIRONMENT: 'sandbox', NIDHI_TENANT_ID: `synthetic-capture-${randomId}`,
      NIDHI_CUSTOMER_WORKSPACE: 'local_demo', NIDHI_ORIGIN: origin, NIDHI_PRODUCTION_FINANCIAL_EXECUTION: 'false',
      NIDHI_DEMO_DEFAULT_PASSWORD: password, NIDHI_SKIP_PRISMA_GENERATE: '1',
      NIDHI_SANDBOX_SUPERADMIN_PASSWORD: password, NIDHI_SANDBOX_MAKER_PASSWORD: password,
      NIDHI_SANDBOX_CHECKER_PASSWORD: password, NIDHI_SANDBOX_TELLER_PASSWORD: password,
      NIDHI_SANDBOX_WEBHOOK_SECRET: secret,
      AUTH_URL: origin, NEXTAUTH_URL: origin, APP_URL: origin, NEXT_PUBLIC_APP_URL: origin,
      AUTH_SECRET: secret, NEXTAUTH_SECRET: secret, PII_ENCRYPTION_KEY: randomBytes(32).toString('hex'),
      CHECKPOINT_DISABLE: '1', NEXT_TELEMETRY_DISABLED: '1', NEXT_DIST_DIR: basename(dist),
      NEXT_TEST_TSCONFIG: relative(root, join(dist, 'tsconfig.json')),
    };
    const compatibility = join(scratch, 'server-components.cjs');
    const serverOnlyMarker = pathToFileURL(require.resolve('next/dist/compiled/server-only/empty.js')).href;
    await writeFile(compatibility, `const { registerHooks } = require('node:module');\nregisterHooks({ resolve(specifier, context, next) {\n  return specifier === 'server-only' ? { url: ${JSON.stringify(serverOnlyMarker)}, shortCircuit: true } : next(specifier, context);\n} });\n`);
    const runSeed = async (script: string, flags: string[]) => {
      try {
        return (await execFile(process.execPath, ['--require', compatibility, '--import', 'tsx', script, ...flags], {
          cwd: root, env, timeout: 210_000, maxBuffer: 3_000_000, windowsHide: true,
        })).stdout;
      } catch (error: unknown) {
        const failure = error as { stderr?: string; code?: string };
        const details = failure.stderr?.replaceAll(password, '[synthetic password]').replaceAll(dbUrl.href, '[local database]')
          .split(/\r?\n/).map(line => line.trim()).filter(Boolean).slice(-12).join('\n');
        throw new Error(`${script} failed${details ? `\n${details}` : ` (${failure.code ?? 'unknown error'})`}`);
      }
    };
    console.log(`Migrating isolated sandbox ${schema}`);
    const provision = await runSeed('scripts/provision-nidhi-sandbox.ts', ['--customer-workspace']);
    const matrix = provision.match(/^  NIDHI_SANDBOX_LEDGER_MATRIX_SHA256=([a-f0-9]{64})\s*$/m)?.[1];
    if (!matrix) throw new Error('Provisioning did not report its posting matrix');
    Object.assign(env, { NIDHI_SANDBOX_LEDGER_MATRIX_SHA256: matrix });
    console.log('Seeding synthetic member and financial workflows');
    const seeded = await runSeed('scripts/seed-nidhi-hosted-demo.ts', ['--local', '--onboarding-capture']);
    const result = seeded.match(/\{\s*"seeded":[\s\S]*\}\s*$/)?.[0];
    if (!result) throw new Error('Demo seed did not report its completion');
    const seed = JSON.parse(result) as { ledgerBalanced: boolean; capture: Parameters<typeof onboardingScreens>[0] };
    if (!seed.ledgerBalanced || !seed.capture) throw new Error('Incomplete or unbalanced capture fixture');
    const plan = onboardingScreens(seed.capture);
    const expected = [14, 18, 18, 28, 24].flatMap((size, phase) =>
      Array.from({ length: size }, (_, index) => `P${phase + 1}-S${String(index + 1).padStart(2, '0')}`));
    if (plan.map(screen => screen.id).join() !== expected.join()) throw new Error('Capture plan does not match all 102 PRD screen IDs');

    await writeFile(join(dist, 'tsconfig.json'), JSON.stringify({ extends: '../tsconfig.json' }));
    const runningServer = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'dev', '--webpack', '-H', '127.0.0.1', '-p', String(port)], {
      cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
    });
    server = runningServer;
    runningServer.stdout?.resume();
    runningServer.stderr?.resume();
    browserOpened = true;
    for (const deadline = Date.now() + 150_000;;) {
      if (runningServer.exitCode !== null || Date.now() >= deadline) throw new Error('Isolated Nidhi server did not start');
      const ready = await fetch(`${origin}/nidhi/login`, { signal: AbortSignal.timeout(8_000) })
        .then(response => response.ok, () => false);
      if (ready) break;
      await new Promise(done => setTimeout(done, 850));
    }

    const program = await readFile(join(root, 'scripts/nidhi-onboarding-browser.js'), 'utf8');
    const config = JSON.stringify({ origin, output, plan, usernames, password, contextPath: NIDHI_CUSTOMER_CONTEXT_PATH });
    await writeFile(join(scratch, 'capture.js'), program.replace('/* CAPTURE_CONFIG */ null', () => config), { mode: 0o600 });
    await cliRun(['open', `${origin}/nidhi/login`]);
    console.log('Capturing 102 screen contracts in one Playwright CLI run');
    let stdout: string;
    try {
      ({ stdout } = await cliRun(['--raw', 'run-code', '--filename=capture.js'], 12 * 60_000));
    } catch {
      throw new Error('Playwright CLI capture failed or timed out before producing its report');
    }
    const payload = stdout.match(/NIDHI_CAPTURE:([A-Za-z0-9+/=]+)/)?.[1];
    if (!payload) throw new Error('Playwright CLI returned no capture result');
    const entries = JSON.parse(Buffer.from(payload, 'base64').toString('utf8')) as Array<{
      id: string; file?: string; status: 'captured' | 'blocked'; error?: string;
    }>;
    if (entries.map(item => item.id).join() !== expected.join()) throw new Error('Capture report does not match its screen plan');

    const manifest = await Promise.all(entries.map(async (item, index) => {
      if (item.status === 'blocked') return { ...plan[index], ...item };
      if (item.file !== `${item.id.toLowerCase()}.png`) throw new Error(`Unexpected file name for ${item.id}`);
      const png = await readFile(join(output, item.file));
      if (!png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) throw new Error(`Invalid PNG for ${item.id}`);
      return { ...plan[index], ...item, sha256: createHash('sha256').update(png).digest('hex') };
    }));
    const { stdout: revision } = await execFile('git', ['rev-parse', 'HEAD'], { cwd: root });
    await writeFile(join(output, 'manifest.json'), JSON.stringify({ revision: revision.trim(), language: 'en', viewport: '1440x900', screens: manifest }, null, 2) + '\n');
    const figures = manifest.map(item => `<li><strong>${escapeHtml(item.id)} ${escapeHtml(item.title)}</strong> · ${escapeHtml(item.role)}<br>${item.file ? `<a href="${item.file}">Open screenshot</a>` : escapeHtml(item.error ?? 'Capture blocked')}</li>`).join('\n');
    await writeFile(join(output, 'index.html'), `<!doctype html><html lang="en"><meta charset="utf-8"><title>NidhiCore onboarding screenshots</title><h1>NidhiCore onboarding screenshots</h1><p>Local synthetic sandbox</p><ol>${figures}</ol></html>\n`);
    const blocked = manifest.filter(item => item.status === 'blocked');
    for (const item of blocked) console.log(`${item.id} blocked: ${item.error}`);
    console.log(`${manifest.length - blocked.length}/${expected.length} screenshots captured. ${output}`);
    if (blocked.length) process.exitCode = 1;
  } finally {
    if (browserOpened) await cliRun(['close']).catch(() => undefined);
    if (server?.pid && server.exitCode === null) {
      if (process.platform === 'win32') {
        await execFile('taskkill.exe', ['/pid', String(server.pid), '/t', '/f'], { timeout: 15_000 }).catch(() => undefined);
      } else {
        server.kill('SIGTERM');
        await new Promise<void>(done => server?.once('exit', () => done()));
      }
    }
    if (created) await db.query('DROP DATABASE ??', [schema]);
    await db.end();
    for (const [path, parent, prefix] of [[scratch, tmpdir(), 'nidhi-onboarding-'], [dist, root, '.next-nidhi-capture-']]) {
      if (resolve(dirname(path)) === resolve(parent) && basename(path).startsWith(prefix)) {
        await rm(path, { recursive: true, force: true, maxRetries: 3 }).catch(() => undefined);
      }
    }
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
