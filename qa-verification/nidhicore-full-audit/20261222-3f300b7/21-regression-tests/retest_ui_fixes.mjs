import path from 'node:path';
import { chromium } from 'playwright';

const authDir = path.resolve('qa-verification/nidhicore-full-audit/20261222-3f300b7/20-execution-logs/auth');
const ssDir = path.resolve('qa-verification/nidhicore-full-audit/20261222-3f300b7/15-screenshots');

const b = await chromium.launch({ headless: true });

try {
  // 1. /nidhi/reset-password inline style check (D-008)
  const c1 = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p1 = await c1.newPage();
  await p1.goto('http://127.0.0.1:3100/nidhi/reset-password', { waitUntil: 'domcontentloaded' });
  await p1.waitForTimeout(500);
  const inlineCount = await p1.evaluate(() =>
    [...document.querySelectorAll('[style]')].filter((el) => {
      const nonCustom = (el.getAttribute('style') || '')
        .split(';')
        .map((s) => s.trim())
        .filter((s) => s && !s.startsWith('--'));
      return nonCustom.length > 0 && el.offsetParent !== null;
    }).length,
  );
  await p1.screenshot({ path: path.join(ssDir, 'RETEST_D008_RESET_PASSWORD_DESKTOP.png') });
  console.log('D008_RESET_PASSWORD_INLINE_STYLES:', inlineCount);
  await c1.close();

  // 2. /nidhi/app/accounting unlabeled inputs check (D-009)
  const c2 = await b.newContext({ viewport: { width: 1440, height: 900 }, storageState: path.join(authDir, 'superadmin.json') });
  const p2 = await c2.newPage();
  await p2.goto('http://127.0.0.1:3100/nidhi/app/accounting', { waitUntil: 'domcontentloaded' });
  await p2.waitForTimeout(800);
  const unlabeledInputs = await p2.evaluate(() =>
    [...document.querySelectorAll('input, select, textarea')].filter((el) => {
      if (el.offsetParent === null || el.type === 'hidden') return false;
      const hasFor = el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      const hasWrap = el.closest('label');
      const hasAria = el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.getAttribute('placeholder');
      return !hasFor && !hasWrap && !hasAria;
    }).length,
  );
  console.log('D009_ACCOUNTING_UNLABELED_INPUTS:', unlabeledInputs);
  await c2.close();

  // 3. Teller direct-URL access to Phase 1 setup (D-003 UI check)
  const c3 = await b.newContext({ viewport: { width: 1440, height: 900 }, storageState: path.join(authDir, 'teller.json') });
  const p3 = await c3.newPage();
  await p3.goto('http://127.0.0.1:3100/nidhi/app/company/setup?phase=1', { waitUntil: 'domcontentloaded' });
  await p3.waitForTimeout(800);
  const hasDeniedAlert = await p3.locator('.workspace-denied-card[role="alert"]').isVisible().catch(() => false);
  const tellerText = await p3.evaluate(() => (document.querySelector('main')?.innerText || '').trim().slice(0, 200));
  await p3.screenshot({ path: path.join(ssDir, 'RETEST_D003_TELLER_PHASE1_DENIED.png') });
  console.log('D003_TELLER_PHASE1_DENIED_CARD:', hasDeniedAlert, '| text:', tellerText.replace(/\s+/g, ' '));
  await c3.close();

  // 4. Maker still allowed Phase 1 setup (no regression)
  const c4 = await b.newContext({ viewport: { width: 1440, height: 900 }, storageState: path.join(authDir, 'maker.json') });
  const p4 = await c4.newPage();
  await p4.goto('http://127.0.0.1:3100/nidhi/app/company/setup?phase=1', { waitUntil: 'domcontentloaded' });
  await p4.waitForTimeout(800);
  const makerDenied = await p4.locator('.workspace-denied-card[role="alert"]').isVisible().catch(() => false);
  console.log('D003_MAKER_PHASE1_DENIED_CARD:', makerDenied);
  await c4.close();

  // 5. Checker still allowed Phase 1 setup
  const c5 = await b.newContext({ viewport: { width: 1440, height: 900 }, storageState: path.join(authDir, 'checker.json') });
  const p5 = await c5.newPage();
  await p5.goto('http://127.0.0.1:3100/nidhi/app/company/setup?phase=1', { waitUntil: 'domcontentloaded' });
  await p5.waitForTimeout(800);
  const checkerDenied = await p5.locator('.workspace-denied-card[role="alert"]').isVisible().catch(() => false);
  console.log('D003_CHECKER_PHASE1_DENIED_CARD:', checkerDenied);
  await c5.close();
} finally {
  await b.close();
}
