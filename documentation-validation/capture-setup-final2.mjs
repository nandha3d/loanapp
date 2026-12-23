import fs from 'node:fs';
import { chromium } from 'playwright';

const txt = fs.readFileSync('nidhi-sandbox-credentials.txt', 'utf8');
const creds = {};
for (const b of txt.split(/\r?\n\r?\n/)) {
  const u = b.match(/Username:\s*(\S+)/)?.[1];
  const p = b.match(/Password:\s*(\S+)/)?.[1];
  if (u && p) creds[u] = p;
}

const hideTour = async (page) => page.evaluate(() => {
  const style = document.createElement('style');
  style.textContent = '[class*="tour-launcher"], [class*="tour-pill"], [class*="tour-fab"], [class*="tour-minimized"], .nidhi-tour-dock, .nidhi-tour-launcher { display: none !important; }';
  document.head.appendChild(style);
  for (const el of document.querySelectorAll('div, button, aside, section')) {
    if (el.children.length <= 4 && /Resume Tour/i.test(el.textContent || '') && getComputedStyle(el).position === 'fixed') {
      el.style.display = 'none';
    }
  }
});

const browser = await chromium.launch({ headless: true });
try {
  const login = async (user) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    page.setDefaultTimeout(30000);
    await page.goto('http://localhost:3000/nidhi/login', { waitUntil: 'domcontentloaded' });
    await page.locator('input[name="username"], input[type="text"]').first().fill(user);
    await page.locator('input[type="password"]').first().fill(creds[user]);
    await page.locator('button[type="submit"]').first().click();
    await page.waitForURL((u) => !u.pathname.includes('/nidhi/login'), { timeout: 30000 });
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    return { ctx, page };
  };

  // 12: Checker direct URL to P1-S03
  const c = await login('nidhi_checker');
  await c.page.goto('http://localhost:3000/nidhi/app/company/setup?phase=1&section=legal&screen=P1-S03&lang=en&theme=default', { waitUntil: 'domcontentloaded' });
  await c.page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  await c.page.waitForTimeout(800);
  if (!(await c.page.locator('[role="dialog"]').count())) {
    await c.page.getByRole('button', { name: 'View Details' }).first().click();
    await c.page.waitForTimeout(800);
  }
  const rev = c.page.locator('[role="dialog"]').getByText('Checker Identity Review & Audit Bundle').first();
  if (await rev.count()) {
    await rev.click();
    await c.page.waitForTimeout(700);
  }
  await hideTour(c.page);
  await c.page.screenshot({ path: 'documentation-validation/setup-captures/12-p1-checker-review.png' });
  console.log('12 OK url=', c.page.url(), 'dialog=', await c.page.locator('[role="dialog"]').count());
  await c.ctx.close();

  // 15: Maker direct URL to P2-S05 + clean 09 & 13
  const m = await login('nidhi_maker');
  await m.page.goto('http://localhost:3000/nidhi/app/company/setup?phase=2&tab=sec05&screen=P2-S05&lang=en&theme=default', { waitUntil: 'domcontentloaded' });
  await m.page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  await m.page.waitForTimeout(800);
  if (!(await m.page.locator('[role="dialog"]').count())) {
    await m.page.getByRole('button', { name: 'View Details' }).first().click();
    await m.page.waitForTimeout(800);
  }
  const lim = m.page.locator('[role="dialog"]').getByText('Lifecycle, Intimation & Limits').first();
  if (await lim.count()) {
    await lim.click();
    await m.page.waitForTimeout(700);
  }
  await hideTour(m.page);
  await m.page.screenshot({ path: 'documentation-validation/setup-captures/15-p2-branch-limits.png' });
  console.log('15 OK url=', m.page.url(), 'dialog=', await m.page.locator('[role="dialog"]').count());

  await m.page.goto('http://localhost:3000/nidhi/app/company/setup?phase=1&lang=en&theme=default', { waitUntil: 'domcontentloaded' });
  await m.page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  await hideTour(m.page);
  await m.page.screenshot({ path: 'documentation-validation/setup-captures/09-company-setup-phase1.png' });

  await m.page.goto('http://localhost:3000/nidhi/app/company/setup?phase=2&lang=en&theme=default', { waitUntil: 'domcontentloaded' });
  await m.page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  await hideTour(m.page);
  await m.page.screenshot({ path: 'documentation-validation/setup-captures/13-company-setup-phase2.png' });
  console.log('09/13 OK');
  await m.ctx.close();
} finally {
  await browser.close();
}
