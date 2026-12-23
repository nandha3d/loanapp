import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE_URL = 'http://127.0.0.1:3100';
const OUT = 'qa-verification/nidhicore-full-audit/20261222-3f300b7';
const AUTH_DIR = path.join(OUT, '20-execution-logs/auth');
const SS_DIR = path.join(OUT, '15-screenshots');
const UI_DIR = path.join(OUT, '11-ui-ux-audit');
const PERF_DIR = path.join(OUT, '12-performance');

const routes = fs
  .readFileSync(path.join(UI_DIR, 'app_routes.txt'), 'utf8')
  .split(/\r?\n/)
  .map((s) => s.trim())
  .filter(Boolean);

const roles = [
  { name: 'unauth', storage: null },
  { name: 'superadmin', storage: path.join(AUTH_DIR, 'superadmin.json') },
  { name: 'maker', storage: path.join(AUTH_DIR, 'maker.json') },
  { name: 'checker', storage: path.join(AUTH_DIR, 'checker.json') },
  { name: 'teller', storage: path.join(AUTH_DIR, 'teller.json') },
];

const routeToPhaseMod = (route) => {
  if (route.includes('phase=1')) return 'P01_SETUP';
  if (route.includes('phase=2')) return 'P02_SETUP';
  if (route.includes('phase=3')) return 'P03_SETUP';
  if (route.includes('phase=4')) return 'P04_SETUP';
  if (route.includes('phase=5')) return 'P05_SETUP';
  if (route.includes('/sandbox')) return 'P05_SANDBOX';
  if (route.includes('/members')) return 'P02_MEMBERS';
  if (route.includes('/shares')) return 'P02_SHARES';
  if (route.includes('/deposits')) return 'P04_DEPOSITS';
  if (route.includes('/lending')) return 'P04_LENDING';
  if (route.includes('/collections')) return 'P05_COLLECTIONS';
  if (route.includes('/teller')) return 'P02_TELLER';
  if (route.includes('/accounting')) return 'P02_ACCOUNTING';
  if (route.includes('/compliance')) return 'P01_COMPLIANCE';
  if (route.includes('/approvals')) return 'P05_APPROVALS';
  if (route.includes('/staff')) return 'P02_STAFF';
  if (route.includes('/company/setup')) return 'P01_SETUP';
  if (route.includes('/company')) return 'P01_COMPANY';
  if (route.includes('/profile')) return 'P00_PROFILE';
  if (route.includes('/login')) return 'P00_AUTH';
  if (route === '/nidhi/app') return 'P00_DASHBOARD';
  return 'P00_' + route.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '').toUpperCase().slice(0, 18);
};

async function inspectDom(page) {
  return await page.evaluate(() => {
    const html = document.documentElement;
    const overflowX = html.scrollWidth - window.innerWidth;
    const inlineNodes = [...document.querySelectorAll('[style]')].filter((el) => {
      const s = el.getAttribute('style') || '';
      // Exclude theme-root custom-property bindings permitted by UI-4
      const nonCustom = s
        .split(';')
        .map((p) => p.trim())
        .filter(Boolean)
        .filter((p) => !p.startsWith('--'));
      return nonCustom.length > 0 && el.offsetParent !== null;
    });
    const leftBorderHits = [];
    for (const el of document.querySelectorAll('div, section, article, aside, main, p, li')) {
      if (el.offsetParent === null) continue;
      const cs = getComputedStyle(el);
      const blw = parseFloat(cs.borderLeftWidth) || 0;
      const btw = parseFloat(cs.borderTopWidth) || 0;
      const brw = parseFloat(cs.borderRightWidth) || 0;
      const bbw = parseFloat(cs.borderBottomWidth) || 0;
      const r = el.getBoundingClientRect();
      if (blw >= 3 && r.width > 80 && r.height > 28 && cs.borderLeftStyle !== 'none' && blw > Math.max(btw, brw, bbw)) {
        leftBorderHits.push({ tag: el.tagName, cls: String(el.className || '').slice(0, 60), blw });
      }
    }
    const text = document.body ? document.body.innerText : '';
    const cuidMatches = [...new Set((text.match(/\bc[a-z0-9]{24}\b/g) || []))].slice(0, 10);
    const navItems = [...document.querySelectorAll('aside a, nav a')].map((a) => ({
      text: (a.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60),
      href: a.getAttribute('href'),
    }));
    const rawButtons = [...document.querySelectorAll('button')].filter((b) => b.offsetParent !== null);
    const unlabeledIconBtns = rawButtons.filter((b) => {
      const txt = (b.textContent || '').trim();
      const al = (b.getAttribute('aria-label') || b.getAttribute('title') || '').trim();
      return txt.length === 0 && al.length === 0;
    }).length;
    const unlabeledInputs = [...document.querySelectorAll('input, select, textarea')].filter((el) => {
      if (el.offsetParent === null || el.type === 'hidden') return false;
      const id = el.id;
      const hasFor = id && document.querySelector(`label[for="${CSS.escape(id)}"]`);
      const hasWrap = el.closest('label');
      const hasAria = el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.getAttribute('placeholder');
      return !hasFor && !hasWrap && !hasAria;
    }).length;
    const h1 = (document.querySelector('h1')?.textContent || '').trim().slice(0, 80);
    const bodyLen = text.trim().length;
    return {
      overflowX,
      scrollWidth: html.scrollWidth,
      innerWidth: window.innerWidth,
      inlineStyleCount: inlineNodes.length,
      inlineSamples: inlineNodes.slice(0, 5).map((e) => ({
        tag: e.tagName,
        cls: String(e.className || '').slice(0, 40),
        style: (e.getAttribute('style') || '').slice(0, 80),
      })),
      leftAccentBorderCount: leftBorderHits.length,
      leftAccentBorderSamples: leftBorderHits.slice(0, 5),
      rawCuids: cuidMatches,
      navCount: navItems.length,
      navItems: navItems.slice(0, 40),
      unlabeledIconBtns,
      unlabeledInputs,
      h1,
      bodyLen,
      hasPlaceholderText: /lorem ipsum|todo:|coming soon|not implemented/i.test(text),
    };
  });
}

async function run() {
  const browser = await chromium.launch({ headless: true });
  const matrix = [];
  const sidebarByRole = {};
  const perfRows = [];
  const a11yRows = [];
  let ssCount = 0;

  try {
    // 1. Route x Role matrix
    for (const role of roles) {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        ...(role.storage ? { storageState: role.storage } : {}),
      });
      const page = await context.newPage();
      page.setDefaultTimeout(20000);

      for (const route of routes) {
        const consoleErrors = [];
        const failedRequests = [];
        const onConsole = (msg) => {
          if (msg.type() === 'error') consoleErrors.push(msg.text().slice(0, 200));
        };
        const onResp = (res) => {
          if (res.status() >= 400) {
            failedRequests.push({ url: res.url().replace(BASE_URL, ''), status: res.status() });
          }
        };
        page.on('console', onConsole);
        page.on('response', onResp);

        const t0 = Date.now();
        let status = null;
        let finalUrl = '';
        let title = '';
        let error = null;
        let dom = null;
        try {
          const resp = await page.goto(BASE_URL + route, { waitUntil: 'domcontentloaded', timeout: 25000 });
          status = resp ? resp.status() : null;
          await page.waitForTimeout(800);
          finalUrl = page.url().replace(BASE_URL, '');
          title = await page.title();
          dom = await inspectDom(page);

          if (role.name !== 'unauth' && route === '/nidhi/app' && !sidebarByRole[role.name]) {
            sidebarByRole[role.name] = dom.navItems;
          }

          // Capture screenshot for primary role views + login/unauth
          const isPrimaryCapture =
            (role.name === 'superadmin' && route.startsWith('/nidhi/app')) ||
            (role.name === 'unauth' && ['/nidhi/login', '/nidhi/forgot-password', '/nidhi/reset-password', '/nidhi/member/login'].includes(route)) ||
            (role.name === 'maker' && ['/nidhi/app', '/nidhi/app/members', '/nidhi/app/deposits', '/nidhi/app/lending', '/nidhi/app/compliance'].includes(route)) ||
            (role.name === 'checker' && ['/nidhi/app', '/nidhi/app/approvals', '/nidhi/app/accounting'].includes(route)) ||
            (role.name === 'teller' && ['/nidhi/app', '/nidhi/app/teller', '/nidhi/app/collections', '/nidhi/app/company/setup'].includes(route));

          if (isPrimaryCapture && !error) {
            const tag = routeToPhaseMod(route);
            const fname = `${tag}_SWEEP_TC001_01_${role.name.toUpperCase()}_DESKTOP_${status && status < 400 ? 'PASS' : 'FAIL'}.png`;
            await page.screenshot({ path: path.join(SS_DIR, fname), fullPage: false });
            ssCount++;
          }
        } catch (e) {
          error = e.message.slice(0, 200);
        }
        const loadMs = Date.now() - t0;
        page.off('console', onConsole);
        page.off('response', onResp);

        const row = {
          role: role.name,
          route,
          status,
          finalUrl,
          title,
          loadMs,
          error,
          consoleErrorsCount: consoleErrors.length,
          consoleErrors: consoleErrors.slice(0, 3),
          failedRequestsCount: failedRequests.length,
          failedRequests: failedRequests.slice(0, 5),
          ...(dom
            ? {
                h1: dom.h1,
                bodyLen: dom.bodyLen,
                overflowX: dom.overflowX,
                inlineStyleCount: dom.inlineStyleCount,
                inlineSamples: dom.inlineSamples,
                leftAccentBorderCount: dom.leftAccentBorderCount,
                leftAccentBorderSamples: dom.leftAccentBorderSamples,
                rawCuids: dom.rawCuids,
                unlabeledIconBtns: dom.unlabeledIconBtns,
                unlabeledInputs: dom.unlabeledInputs,
                hasPlaceholderText: dom.hasPlaceholderText,
              }
            : {}),
        };
        matrix.push(row);
        if (role.name === 'superadmin') {
          perfRows.push({ route, status, loadMs, consoleErrorsCount: consoleErrors.length, failedRequestsCount: failedRequests.length });
          a11yRows.push({ route, unlabeledIconBtns: dom?.unlabeledIconBtns ?? null, unlabeledInputs: dom?.unlabeledInputs ?? null, h1: dom?.h1 ?? '' });
        }
      }
      await context.close();
      console.log(`Role ${role.name} done (${routes.length} routes)`);
    }

    // 2. 4-viewport responsive audit on key screens (superadmin)
    const viewports = [
      { name: 'DESKTOP', width: 1440, height: 900 },
      { name: 'LAPTOP', width: 1366, height: 768 },
      { name: 'TABLET', width: 768, height: 1024 },
      { name: 'MOBILE', width: 390, height: 844 },
    ];
    const vpScreens = [
      '/nidhi/login',
      '/nidhi/app',
      '/nidhi/app/company/setup?phase=1',
      '/nidhi/app/company/setup?phase=2',
      '/nidhi/app/company/setup?phase=3',
      '/nidhi/app/company/setup?phase=4',
      '/nidhi/app/company/setup?phase=5',
      '/nidhi/app/members',
      '/nidhi/app/deposits',
      '/nidhi/app/lending',
      '/nidhi/app/teller',
      '/nidhi/app/accounting',
      '/nidhi/app/compliance',
      '/nidhi/app/sandbox',
    ];
    const viewportResults = [];
    for (const vp of viewports) {
      const ctx = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        storageState: path.join(AUTH_DIR, 'superadmin.json'),
      });
      const page = await ctx.newPage();
      for (const route of vpScreens) {
        try {
          const useUnauth = route === '/nidhi/login';
          const targetCtx = useUnauth
            ? await browser.newContext({ viewport: { width: vp.width, height: vp.height } })
            : null;
          const p = targetCtx ? await targetCtx.newPage() : page;
          await p.goto(BASE_URL + route, { waitUntil: 'domcontentloaded', timeout: 25000 });
          await p.waitForTimeout(600);
          const dom = await inspectDom(p);
          const tag = routeToPhaseMod(route);
          const fname = `${tag}_VP_TC001_01_SUPERADMIN_${vp.name}_${dom.overflowX <= 1 ? 'PASS' : 'FAIL'}.png`;
          if (vp.name !== 'DESKTOP' || route.includes('phase=')) {
            await p.screenshot({ path: path.join(SS_DIR, fname), fullPage: false });
            ssCount++;
          }
          viewportResults.push({ viewport: vp.name, width: vp.width, height: vp.height, route, overflowX: dom.overflowX, scrollWidth: dom.scrollWidth, innerWidth: dom.innerWidth, screenshot: fname });
          if (targetCtx) await targetCtx.close();
        } catch (e) {
          viewportResults.push({ viewport: vp.name, width: vp.width, height: vp.height, route, error: e.message.slice(0, 150) });
        }
      }
      await ctx.close();
      console.log(`Viewport ${vp.name} done`);
    }

    // 3. 6-locale audit on dashboard and phase=1
    const locales = ['en', 'ta', 'hi', 'te', 'kn', 'ml'];
    const localeResults = [];
    for (const loc of locales) {
      const ctx = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        storageState: path.join(AUTH_DIR, 'superadmin.json'),
      });
      await ctx.addCookies([{ name: 'locale', value: loc, domain: '127.0.0.1', path: '/' }]);
      await ctx.addCookies([{ name: 'NEXT_LOCALE', value: loc, domain: '127.0.0.1', path: '/' }]);
      await ctx.addCookies([{ name: 'lang', value: loc, domain: '127.0.0.1', path: '/' }]);
      const page = await ctx.newPage();
      for (const route of ['/nidhi/app', '/nidhi/app/company/setup?phase=1']) {
        await page.goto(BASE_URL + route, { waitUntil: 'domcontentloaded', timeout: 25000 });
        await page.waitForTimeout(700);
        const sample = await page.evaluate(() => {
          const txt = (document.body?.innerText || '').trim();
          const hasNonAscii = /[^\x00-\x7F]/.test(txt);
          const nonAsciiCount = (txt.match(/[^\x00-\x7F]/g) || []).length;
          return {
            h1: (document.querySelector('h1')?.textContent || '').trim(),
            hasNonAscii,
            nonAsciiCount,
            snippet: txt.slice(0, 260).replace(/\s+/g, ' '),
          };
        });
        const tag = routeToPhaseMod(route);
        const fname = `${tag}_I18N_${loc.toUpperCase()}_01_SUPERADMIN_DESKTOP_${loc === 'en' || sample.nonAsciiCount > 10 ? 'PASS' : 'FAIL'}.png`;
        await page.screenshot({ path: path.join(SS_DIR, fname), fullPage: false });
        ssCount++;
        localeResults.push({ locale: loc, route, ...sample, screenshot: fname });
      }
      await ctx.close();
      console.log(`Locale ${loc} done`);
    }

    fs.writeFileSync(path.join(UI_DIR, 'route_role_matrix.json'), JSON.stringify(matrix, null, 2));
    fs.writeFileSync(path.join(UI_DIR, 'sidebar_by_role.json'), JSON.stringify(sidebarByRole, null, 2));
    fs.writeFileSync(path.join(UI_DIR, 'viewport_audit.json'), JSON.stringify(viewportResults, null, 2));
    fs.writeFileSync(path.join(UI_DIR, 'locale_audit.json'), JSON.stringify(localeResults, null, 2));
    fs.writeFileSync(path.join(PERF_DIR, 'page_load_perf.json'), JSON.stringify(perfRows, null, 2));
    fs.writeFileSync(path.join(UI_DIR, 'a11y_audit.json'), JSON.stringify(a11yRows, null, 2));
    console.log(`SWEEP_COMPLETE screenshots=${ssCount} matrixRows=${matrix.length}`);
  } finally {
    await browser.close();
  }
}

run().catch((e) => {
  console.error('SWEEP_ERROR:', e);
  process.exit(1);
});
