import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve('client-documentation');
const REPORT_OUT = path.resolve('documentation-validation/DOCUMENTATION_VALIDATION_REPORT.html');
const JSON_OUT = path.resolve('documentation-validation/portal-verification-results.json');

function collectHtmlFiles(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) collectHtmlFiles(full, out);
    else if (ent.name.endsWith('.html')) out.push(full);
  }
  return out;
}

const htmlFiles = collectHtmlFiles(ROOT);
const brokenLinks = [];
const missingAssets = [];
const consoleErrors = [];
const overflowIssues = [];
const checks = [];

function checkLocalRef(fromFile, ref, type) {
  if (!ref || ref.startsWith('#') || ref.startsWith('http://') || ref.startsWith('https://') || ref.startsWith('mailto:') || ref.startsWith('javascript:') || ref.startsWith('data:')) return;
  const clean = ref.split('#')[0].split('?')[0];
  if (!clean) return;
  const target = path.resolve(path.dirname(fromFile), clean);
  if (!fs.existsSync(target)) {
    const relFrom = path.relative(ROOT, fromFile);
    if (type === 'link') brokenLinks.push({ from: relFrom, ref });
    else missingAssets.push({ from: relFrom, ref, type });
  }
}

// 1. Static link & asset crawl across ALL HTML pages
for (const file of htmlFiles) {
  const html = fs.readFileSync(file, 'utf8');
  for (const m of html.matchAll(/\bhref="([^"]+)"/g)) checkLocalRef(file, m[1], 'link');
  for (const m of html.matchAll(/\bsrc="([^"]+)"/g)) checkLocalRef(file, m[1], 'asset');
}
checks.push({ name: 'Static crawl — all internal links', pass: brokenLinks.length === 0, detail: `${htmlFiles.length} HTML files scanned, ${brokenLinks.length} broken links` });
checks.push({ name: 'Static crawl — all local CSS/JS/img/PDF assets', pass: missingAssets.length === 0, detail: `${missingAssets.length} missing assets` });

// 2. Playwright live verification over direct file:// URLs
const browser = await chromium.launch({ headless: true });
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push({ url: page.url(), text: msg.text() });
  });
  page.on('pageerror', (err) => consoleErrors.push({ url: page.url(), text: String(err) }));

  // Homepage load (file://)
  await page.goto(pathToFileURL(path.join(ROOT, 'index.html')).href, { waitUntil: 'load' });
  const homeTitle = await page.title();
  checks.push({ name: 'Offline file:// homepage load', pass: homeTitle.includes('NidhiCore'), detail: homeTitle });

  // Global search
  await page.fill('#globalSearch', 'premature closure');
  await page.waitForTimeout(200);
  const hitCount = await page.locator('#searchDropdown .search-hit').count();
  checks.push({ name: 'Global offline search', pass: hitCount > 0, detail: `${hitCount} hits for "premature closure"` });
  await page.fill('#globalSearch', '');

  // Role filter
  await page.selectOption('#roleFilter', 'teller');
  const bannerVisible = await page.locator('#roleBanner.visible').count();
  const dimmedCount = await page.locator('.nav-link.role-dim').count();
  checks.push({ name: 'Role filter (Teller)', pass: bannerVisible === 1 && dimmedCount > 0, detail: `${dimmedCount} nav items dimmed, banner shown` });
  await page.click('#clearRoleFilter');

  // Theme switch
  await page.click('#themeToggle');
  const darkAttr = await page.getAttribute('html', 'data-theme');
  await page.click('#themeToggle');
  const lightAttr = await page.getAttribute('html', 'data-theme');
  checks.push({ name: 'Light / Dark theme toggle', pass: darkAttr === 'dark' && lightAttr === 'light', detail: `toggled ${darkAttr} -> ${lightAttr}` });

  // Guide screenshots, toggle & lightbox
  await page.goto(pathToFileURL(path.join(ROOT, 'guides/fixed-deposits/index.html')).href, { waitUntil: 'load' });
  const brokenImgs = await page.evaluate(() => [...document.querySelectorAll('img')].filter((i) => !i.complete || i.naturalWidth === 0).length);
  checks.push({ name: 'Guide screenshot loading (FD)', pass: brokenImgs === 0, detail: `${brokenImgs} broken images` });

  const toggleBtn = page.locator('[data-toggle-shot]').first();
  const beforeSrc = await page.locator('.shot-card img').first().getAttribute('src');
  await toggleBtn.click();
  const afterSrc = await page.locator('.shot-card img').first().getAttribute('src');
  checks.push({ name: 'Original vs Annotated toggle', pass: beforeSrc !== afterSrc && afterSrc.includes('/original/'), detail: `${beforeSrc} -> ${afterSrc}` });

  await page.locator('.shot-card img').first().click();
  const lbOpen = await page.locator('#lightbox.open').count();
  await page.click('#lbZoomIn');
  const zoomText = await page.locator('#lbZoomReset').textContent();
  await page.click('#lbClose');
  checks.push({ name: 'Lightbox modal & zoom', pass: lbOpen === 1 && zoomText === '125%', detail: `open=${lbOpen}, zoom=${zoomText}` });

  // Walkthrough navigation
  await page.goto(pathToFileURL(path.join(ROOT, 'workflows/index.html')).href, { waitUntil: 'load' });
  const wt = page.locator('.walkthrough-card').first();
  const c1 = await wt.locator('.wt-counter').textContent();
  await wt.locator('.wt-next').click();
  const c2 = await wt.locator('.wt-counter').textContent();
  await wt.locator('.wt-restart').click();
  const c3 = await wt.locator('.wt-counter').textContent();
  const svgCount = await page.locator('.diagram-box svg').count();
  checks.push({ name: 'Walkthrough player (Next/Restart)', pass: c1.startsWith('Step 1') && c2.startsWith('Step 2') && c3.startsWith('Step 1'), detail: `${c1} -> ${c2} -> ${c3}` });
  checks.push({ name: 'Inline SVG diagrams rendered', pass: svgCount === 13, detail: `${svgCount}/13 diagrams` });

  // Training quiz & bookmark progress
  await page.goto(pathToFileURL(path.join(ROOT, 'training/index.html')).href, { waitUntil: 'load' });
  const answers = ['B', 'C', 'B', 'C', 'B', 'C', 'C', 'B'];
  for (let i = 0; i < answers.length; i++) {
    await page.locator(`input[name="q${i + 1}"][value="${answers[i]}"]`).check();
  }
  await page.click('.quiz-submit-btn');
  const scoreTxt = await page.locator('#quizScoreSummary').textContent();
  checks.push({ name: 'Training quiz scoring (8/8)', pass: scoreTxt.includes('8 / 8') && scoreTxt.includes('PASSED'), detail: scoreTxt });

  // Translations reachable
  await page.goto(pathToFileURL(path.join(ROOT, 'translations/ta/index.html')).href, { waitUntil: 'load' });
  const taLang = await page.getAttribute('html', 'lang');
  await page.goto(pathToFileURL(path.join(ROOT, 'translations/hi/index.html')).href, { waitUntil: 'load' });
  const hiLang = await page.getAttribute('html', 'lang');
  checks.push({ name: 'Multilingual pages (TA / HI)', pass: taLang === 'ta' && hiLang === 'hi', detail: `ta=${taLang}, hi=${hiLang}` });

  // Bookmark persistence on a guide
  await page.goto(pathToFileURL(path.join(ROOT, 'guides/loans/index.html')).href, { waitUntil: 'load' });
  await page.click('#bookmarkBtn');
  const bmTxt = await page.locator('#bookmarkBtn').textContent();
  await page.click('#completeBtn');
  const cmTxt = await page.locator('#completeBtn').textContent();
  checks.push({ name: 'Bookmark & completion tracking', pass: bmTxt === 'Bookmarked' && cmTxt === 'Completed', detail: `${bmTxt}, ${cmTxt}` });

  // Role-Based End-to-End Playbooks page
  await page.goto(pathToFileURL(path.join(ROOT, 'role-playbooks/index.html')).href, { waitUntil: 'load' });
  await page.click('[data-pb-tab="teller"]');
  const tellerActive = await page.locator('.pb-panel[data-pb-panel="teller"].active').count();
  await page.locator('.pb-panel.active input[type="checkbox"]').first().check();
  const pbDoneCount = await page.locator('.pb-panel.active .pb-step.done').count();
  const pbBrokenImgs = await page.evaluate(() => [...document.querySelectorAll('.pb-panel.active img')].filter((i) => !i.complete || i.naturalWidth === 0).length);
  checks.push({ name: 'Role-Based Playbooks (tabs, checklist, images)', pass: tellerActive === 1 && pbDoneCount === 1 && pbBrokenImgs === 0, detail: `tellerActive=${tellerActive}, done=${pbDoneCount}, brokenImgs=${pbBrokenImgs}` });

  // 4 Responsive Viewports check on key pages
  const viewports = [
    { name: 'Desktop', w: 1440, h: 900 },
    { name: 'Laptop', w: 1366, h: 768 },
    { name: 'Tablet', w: 768, h: 1024 },
    { name: 'Mobile', w: 390, h: 844 },
  ];
  const testPages = ['index.html', 'guides/fixed-deposits/index.html', 'workflows/index.html', 'training/index.html', 'role-playbooks/index.html'];
  for (const vp of viewports) {
    await page.setViewportSize({ width: vp.w, height: vp.h });
    for (const rel of testPages) {
      await page.goto(pathToFileURL(path.join(ROOT, rel)).href, { waitUntil: 'load' });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overflow > 4) overflowIssues.push({ vp: `${vp.name} (${vp.w}x${vp.h})`, page: rel, overflow });
    }
  }
  checks.push({ name: 'Responsive layout (4 viewports × 4 pages)', pass: overflowIssues.length === 0, detail: `${overflowIssues.length} overflow issues` });

  // Print media check
  await page.emulateMedia({ media: 'print' });
  await page.goto(pathToFileURL(path.join(ROOT, 'guides/getting-started/index.html')).href, { waitUntil: 'load' });
  const sidebarHiddenInPrint = await page.evaluate(() => getComputedStyle(document.getElementById('portalSidebar')).display === 'none');
  checks.push({ name: 'Print layout hides chrome/sidebar', pass: sidebarHiddenInPrint, detail: `sidebarHidden=${sidebarHiddenInPrint}` });

  checks.push({ name: 'Zero browser console/page errors', pass: consoleErrors.length === 0, detail: `${consoleErrors.length} errors` });
} finally {
  await browser.close();
}

const passed = checks.filter((c) => c.pass).length;
const total = checks.length;
const summary = { testedAt: new Date().toISOString(), htmlFiles: htmlFiles.length, passed, total, checks, brokenLinks, missingAssets, overflowIssues, consoleErrors };
fs.writeFileSync(JSON_OUT, JSON.stringify(summary, null, 2));

fs.writeFileSync(REPORT_OUT, `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8" /><title>NidhiCore Documentation Validation Report</title>
<style>body{font-family:"Segoe UI",Arial,sans-serif;max-width:980px;margin:0 auto;padding:28px;color:#1c1930;line-height:1.5;}h1,h2{color:#4c1d95;}table{width:100%;border-collapse:collapse;margin:14px 0;}th,td{border:1px solid #d8c8fb;padding:8px 10px;text-align:left;font-size:.88rem;}th{background:#f3eeff;}.pass{color:#047857;font-weight:700;}.fail{color:#b91c1c;font-weight:700;}</style>
</head><body>
<h1>NidhiCore Documentation Validation Report</h1>
<p><strong>INTERNAL ONLY.</strong> Tested at: ${summary.testedAt} | Total HTML Pages Scanned: <strong>${htmlFiles.length}</strong> | Verification Checks: <strong>${passed} / ${total} PASS</strong></p>
<table><thead><tr><th>Check</th><th>Result</th><th>Details</th></tr></thead><tbody>
${checks.map((c) => `<tr><td>${c.name}</td><td class="${c.pass ? 'pass' : 'fail'}">${c.pass ? 'PASS' : 'FAIL'}</td><td>${c.detail}</td></tr>`).join('')}
</tbody></table>
${brokenLinks.length ? `<h2>Broken Links</h2><pre>${JSON.stringify(brokenLinks, null, 2)}</pre>` : ''}
${missingAssets.length ? `<h2>Missing Assets</h2><pre>${JSON.stringify(missingAssets, null, 2)}</pre>` : ''}
${overflowIssues.length ? `<h2>Responsive Overflow Issues</h2><pre>${JSON.stringify(overflowIssues, null, 2)}</pre>` : ''}
${consoleErrors.length ? `<h2>Console Errors</h2><pre>${JSON.stringify(consoleErrors, null, 2)}</pre>` : ''}
</body></html>`);

console.log(`PORTAL VERIFY: ${passed}/${total} checks PASS`);
for (const c of checks) console.log(`${c.pass ? 'PASS' : 'FAIL'}  ${c.name} — ${c.detail}`);
if (brokenLinks.length) console.log('BROKEN LINKS:', brokenLinks);
if (missingAssets.length) console.log('MISSING ASSETS:', missingAssets);
if (overflowIssues.length) console.log('OVERFLOW:', overflowIssues);
if (consoleErrors.length) console.log('CONSOLE ERRORS:', consoleErrors);
if (passed < total) process.exitCode = 1;
