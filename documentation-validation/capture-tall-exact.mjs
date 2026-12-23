import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE_URL = 'http://localhost:3000';
const OUT = 'documentation-validation/tall-captures';
fs.mkdirSync(OUT, { recursive: true });

function readCreds() {
  const txt = fs.readFileSync('nidhi-sandbox-credentials.txt', 'utf8');
  const map = {};
  for (const b of txt.split(/\r?\n\r?\n/)) {
    const u = b.match(/Username:\s*(\S+)/)?.[1];
    const p = b.match(/Password:\s*(\S+)/)?.[1];
    if (u && p) map[u] = p;
  }
  return map;
}
const CREDS = readCreds();

const hideNoise = async (page) => page.evaluate(() => {
  const style = document.createElement('style');
  style.id = 'doc-clean-style';
  style.textContent = '[class*="tour-launcher"], [class*="tour-pill"], [class*="tour-fab"], [class*="tour-minimized"], .nidhi-tour-dock, nextjs-portal { display: none !important; }';
  if (!document.getElementById('doc-clean-style')) document.head.appendChild(style);
  for (const el of document.querySelectorAll('div, button, aside, section')) {
    if (el.children.length <= 4 && /Resume Tour|Rendering/i.test(el.textContent || '') && getComputedStyle(el).position === 'fixed') {
      el.style.display = 'none';
    }
  }
});

async function snapPair(page, prefix, label, scrollTargetRatio = 0.99) {
  await page.waitForTimeout(800);
  await hideNoise(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(OUT, `${prefix}-p1.png`), fullPage: false });
  const info = await page.evaluate((ratio) => {
    const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const y = Math.round(max * ratio);
    window.scrollTo(0, y);
    return { sh: document.documentElement.scrollHeight, max, y };
  }, scrollTargetRatio);
  await page.waitForTimeout(400);
  await hideNoise(page);
  await page.screenshot({ path: path.join(OUT, `${prefix}-p2.png`), fullPage: false });
  console.log(`OK ${prefix} (${label}) sh=${info.sh} max=${info.max} y=${info.y}`);
}

const browser = await chromium.launch({ headless: true });
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30000);
  await page.goto(`${BASE_URL}/nidhi/login`, { waitUntil: 'domcontentloaded' });
  await page.locator('input[name="username"], input[type="text"]').first().fill('nidhi_maker');
  await page.locator('input[type="password"]').first().fill(CREDS.nidhi_maker);
  await page.locator('button[type="submit"]').first().click();
  await page.waitForURL((u) => !u.pathname.includes('/nidhi/login'), { timeout: 30000 });
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});

  // 1. Lending -> Collateral & Custody tab (real!)
  await page.goto(`${BASE_URL}/nidhi/app/lending?lang=en&theme=default`, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  await page.getByText('Collateral & Custody', { exact: false }).first().click();
  await page.waitForTimeout(900);
  await snapPair(page, '42-collateral-valuation', 'Collateral & Custody Tab', 0.99);

  // 2. Deposits -> Accounts -> FD-TRIAL-003 (real FD 360!)
  await page.goto(`${BASE_URL}/nidhi/app/deposits?lang=en&theme=default`, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  await page.getByText(/^Accounts\s*\d*$/).first().click();
  await page.waitForTimeout(900);
  await page.getByText('FD-TRIAL-003', { exact: false }).first().click();
  await page.waitForTimeout(1000);
  await snapPair(page, '38-fd-active-certificate', 'FD-TRIAL-003 360', 0.99);

  // 3. Deposits -> Accounts -> RD-46-2026 (real RD 360!)
  await page.goto(`${BASE_URL}/nidhi/app/deposits?lang=en&theme=default`, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  await page.getByText(/^Accounts\s*\d*$/).first().click();
  await page.waitForTimeout(900);
  await page.getByText('RD-46-2026', { exact: false }).first().click();
  await page.waitForTimeout(1000);
  await snapPair(page, '39-rd-account-360', 'RD-46-2026 360', 0.99);

  // 4. Savings -> top & open modal
  await page.goto(`${BASE_URL}/nidhi/app/deposits?lang=en&theme=default`, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  await page.evaluate(() => window.scrollTo(0, 0));
  await hideNoise(page);
  await page.screenshot({ path: path.join(OUT, '33-savings-workspace-p1.png'), fullPage: false });
  console.log('OK 33-savings-workspace-p1 (Deposits overview top)');

  // 5. Members -> inspect first member link/button
  await page.goto(`${BASE_URL}/nidhi/app/members?lang=en&theme=default`, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  const memberBtn = page.locator('tbody tr button, tbody tr a').first();
  if (await memberBtn.count()) {
    console.log('Clicking member:', (await memberBtn.textContent() || '').trim());
    await memberBtn.click();
    await page.waitForTimeout(1000);
    await snapPair(page, '34-deposit-member-eligible', 'Member 360', 0.99);
  } else {
    console.log('NO_MEMBER_BTN_FOUND');
  }

  await ctx.close();
} finally {
  await browser.close();
}
console.log('EXACT_DONE');
