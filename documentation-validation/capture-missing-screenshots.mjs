import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE_URL = process.env.DOC_CAPTURE_BASE_URL || 'http://127.0.0.1:3105';
const AUTH_DIR = 'qa-verification/nidhicore-full-audit/20261222-3f300b7/20-execution-logs/auth';
const OUT_DIR = 'documentation-validation/fresh-captures';
fs.mkdirSync(OUT_DIR, { recursive: true });

const results = [];

async function capture(browser, role, storageFile, targetPath, filename, waitText) {
  let ctx;
  try {
    const opts = { viewport: { width: 1440, height: 900 } };
    if (storageFile && fs.existsSync(storageFile)) {
      const raw = JSON.parse(fs.readFileSync(storageFile, 'utf8'));
      const baseHost = new URL(BASE_URL).hostname;
      if (Array.isArray(raw.cookies)) {
        raw.cookies = raw.cookies.map((c) => ({ ...c, domain: c.domain === '127.0.0.1' ? baseHost : c.domain }));
      }
      opts.storageState = raw;
    }
    ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    page.setDefaultTimeout(25000);
    const url = `${BASE_URL}${targetPath}`;
    const resp = await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle', { timeout: 12000 }).catch(() => {});
    if (waitText) {
      await page.waitForTimeout(800);
    }
    const status = resp ? resp.status() : 0;
    const finalUrl = page.url();
    const title = await page.title().catch(() => '');
    const bodyLen = await page.evaluate(() => (document.body?.innerText || '').trim().length).catch(() => 0);
    const isErr = await page.evaluate(() => /^Internal Server Error$/i.test((document.body?.innerText || '').trim())).catch(() => false);
    const outPath = path.join(OUT_DIR, filename);
    if (!isErr && bodyLen > 40) {
      await page.screenshot({ path: outPath, fullPage: false });
      results.push({ filename, role, targetPath, finalUrl, status, bodyLen, title, captured: true });
      console.log(`OK   ${filename} (${status}, ${bodyLen} chars) -> ${finalUrl}`);
    } else {
      results.push({ filename, role, targetPath, finalUrl, status, bodyLen, title, captured: false, isErr });
      console.log(`SKIP ${filename} (${status}, ${bodyLen} chars, err=${isErr}) -> ${finalUrl}`);
    }
  } catch (err) {
    results.push({ filename, role, targetPath, captured: false, error: String(err.message || err).slice(0, 200) });
    console.log(`ERR  ${filename}: ${String(err.message || err).slice(0, 140)}`);
  } finally {
    if (ctx) await ctx.close().catch(() => {});
  }
}

const browser = await chromium.launch({ headless: true });
try {
  await capture(browser, 'unauth', null, '/nidhi/member/login', 'fresh-member-portal-login.png');
  await capture(browser, 'unauth', null, '/nidhi/login', 'fresh-staff-login.png');
  await capture(browser, 'superadmin', path.join(AUTH_DIR, 'superadmin.json'), '/nidhi/app/shares', 'fresh-shares-1440.png');
  await capture(browser, 'superadmin', path.join(AUTH_DIR, 'superadmin.json'), '/nidhi/app/profile', 'fresh-profile-1440.png');
  await capture(browser, 'superadmin', path.join(AUTH_DIR, 'superadmin.json'), '/nidhi/app/company/setup?phase=2', 'fresh-setup-p2-1440.png');
  await capture(browser, 'superadmin', path.join(AUTH_DIR, 'superadmin.json'), '/nidhi/app/company/setup?phase=3', 'fresh-setup-p3-1440.png');
  await capture(browser, 'superadmin', path.join(AUTH_DIR, 'superadmin.json'), '/nidhi/app/company/setup?phase=4', 'fresh-setup-p4-1440.png');
  await capture(browser, 'superadmin', path.join(AUTH_DIR, 'superadmin.json'), '/nidhi/app/company/setup?phase=5', 'fresh-setup-p5-1440.png');
  await capture(browser, 'superadmin', path.join(AUTH_DIR, 'superadmin.json'), '/nidhi/app/deposits', 'fresh-deposits-1440.png');
  await capture(browser, 'superadmin', path.join(AUTH_DIR, 'superadmin.json'), '/nidhi/app/lending', 'fresh-lending-1440.png');
  await capture(browser, 'maker', path.join(AUTH_DIR, 'maker.json'), '/nidhi/app/approvals', 'fresh-approvals-maker-1440.png');
  await capture(browser, 'checker', path.join(AUTH_DIR, 'checker.json'), '/nidhi/app/approvals', 'fresh-approvals-checker-1440.png');
  await capture(browser, 'superadmin', path.join(AUTH_DIR, 'superadmin.json'), '/nidhi/app/compliance', 'fresh-compliance-1440.png');
  await capture(browser, 'teller', path.join(AUTH_DIR, 'teller.json'), '/nidhi/app/teller', 'fresh-teller-1440.png');
  await capture(browser, 'superadmin', path.join(AUTH_DIR, 'superadmin.json'), '/nidhi/app/sandbox', 'fresh-sandbox-1440.png');
} finally {
  await browser.close();
}

fs.writeFileSync(path.join(OUT_DIR, 'capture-log.json'), JSON.stringify(results, null, 2));
console.log(`DONE: ${results.filter((r) => r.captured).length}/${results.length} captured`);
