import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE_URL = 'http://localhost:3000';
const OUT_DIR = 'documentation-validation/setup-captures';
fs.mkdirSync(OUT_DIR, { recursive: true });

// Read credentials strictly from local gitignored file (never printed or saved in docs)
function readCreds() {
  const txt = fs.readFileSync('nidhi-sandbox-credentials.txt', 'utf8');
  const blocks = txt.split(/\r?\n\r?\n/);
  const map = {};
  for (const b of blocks) {
    const u = b.match(/Username:\s*(\S+)/)?.[1];
    const p = b.match(/Password:\s*(\S+)/)?.[1];
    if (u && p) map[u] = p;
  }
  return map;
}

const CREDS = readCreds();
if (!CREDS.nidhi_superadmin || !CREDS.nidhi_maker || !CREDS.nidhi_checker) {
  throw new Error('Missing sandbox credentials in nidhi-sandbox-credentials.txt');
}

const log = [];

async function login(browser, username) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30000);
  await page.goto(`${BASE_URL}/nidhi/login`, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  await page.locator('input[name="username"], input[type="text"], input[name="email"]').first().fill(username);
  await page.locator('input[type="password"]').first().fill(CREDS[username]);
  await page.locator('button[type="submit"]').first().click();
  await page.waitForURL((u) => !u.pathname.includes('/nidhi/login'), { timeout: 30000 });
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(800);
  console.log(`LOGGED_IN ${username} -> ${page.url()}`);
  return { ctx, page };
}

async function dismissTour(page) {
  // Collapse floating guided-tour bar/pill only if an overlay modal is open (not touching DB!)
  await page.evaluate(() => {
    const tourBackdrop = document.querySelector('.nidhi-tour-dock');
    if (tourBackdrop) tourBackdrop.style.display = 'none';
  }).catch(() => {});
}

async function snap(page, filename, label) {
  await page.waitForTimeout(600);
  await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {});
  await page.waitForTimeout(200);
  const outPath = path.join(OUT_DIR, filename);
  await page.screenshot({ path: outPath, fullPage: false });
  const h1 = await page.locator('h1, h2').first().textContent().catch(() => '');
  log.push({ filename, label, url: page.url(), h1: String(h1 || '').trim().slice(0, 80) });
  console.log(`SNAP ${filename} | ${label} | ${page.url()}`);
}

async function clickFirstText(page, candidates, scopeSelector) {
  const scope = scopeSelector ? page.locator(scopeSelector) : page;
  for (const text of candidates) {
    const loc = scope.getByRole('button', { name: text, exact: false }).first();
    if (await loc.count().catch(() => 0)) {
      if (await loc.isVisible().catch(() => false)) {
        await loc.click();
        await page.waitForTimeout(700);
        return text;
      }
    }
  }
  return null;
}

const browser = await chromium.launch({ headless: true });
try {
  // ==================== 1. MAKER (Matches user's screenshot: clean Company Setup menu, NO Company & Branches) ====================
  const maker = await login(browser, 'nidhi_maker');
  const mp = maker.page;

  // 09 — Phase 1 Overview (Legal & Statutory)
  await mp.goto(`${BASE_URL}/nidhi/app/company/setup?phase=1&lang=en&theme=default`, { waitUntil: 'domcontentloaded' });
  await mp.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  await dismissTour(mp);
  await snap(mp, '09-company-setup-phase1.png', 'Phase 1 Overview (Maker)');

  // 10 — Phase 1 Legal Identity step (inside Setup Wizard / View Details)
  const p1LegalClicked = await clickFirstText(mp, ['View Details', 'Legal Identity', 'Open Setup Wizard']);
  console.log('P1 legal clicked:', p1LegalClicked);
  await mp.waitForTimeout(500);
  await dismissTour(mp);
  await snap(mp, '10-p1-legal-wizard.png', 'Phase 1 Legal Identity');

  // If a modal opened, switch inside modal or close it cleanly
  const closeIfModal = async (p) => {
    const closeBtn = p.locator('[role="dialog"] button[aria-label*="Close" i], [role="dialog"] button:has-text("Close")').first();
    if (await closeBtn.isVisible().catch(() => false)) {
      await p.keyboard.press('Escape');
      await p.waitForTimeout(400);
    }
  };
  await closeIfModal(mp);

  // 11 — Phase 1 Financials & NOF (click timeline step "Financials & NOF" or tab)
  const p1NofClicked = await clickFirstText(mp, ['Financials & NOF']);
  console.log('P1 NOF clicked:', p1NofClicked);
  await mp.waitForTimeout(600);
  await dismissTour(mp);
  await snap(mp, '11-p1-financials-nof.png', 'Phase 1 Financials & NOF');
  await closeIfModal(mp);

  // 13 — Phase 2 Operational Setup Overview (exact match to user's attached screenshot!)
  await mp.goto(`${BASE_URL}/nidhi/app/company/setup?phase=2&lang=en&theme=default`, { waitUntil: 'domcontentloaded' });
  await mp.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  await dismissTour(mp);
  await snap(mp, '13-company-setup-phase2.png', 'Phase 2 Operational Setup Overview (Maker)');

  // 14 — Phase 2 Branches & Staff (click Branches & Staff timeline button)
  const p2BrClicked = await clickFirstText(mp, ['Branches & Staff']);
  console.log('P2 Branches clicked:', p2BrClicked);
  await mp.waitForTimeout(700);
  await dismissTour(mp);
  await snap(mp, '14-p2-branch-register.png', 'Phase 2 Branches & Staff');

  // 15 — Phase 2 Branch Approval Limits (look for Approval Limits / Limits tab inside modal or page)
  const p2LimClicked = await clickFirstText(mp, ['Approval Limits', 'Limits', 'Authority', 'Branch Limits'], '[role="dialog"]');
  console.log('P2 Limits clicked (dialog):', p2LimClicked);
  if (!p2LimClicked) {
    const p2LimPage = await clickFirstText(mp, ['Approval Limits', 'Limits']);
    console.log('P2 Limits clicked (page):', p2LimPage);
  }
  await mp.waitForTimeout(600);
  await dismissTour(mp);
  await snap(mp, '15-p2-branch-limits.png', 'Phase 2 Branch Approval Limits');
  await closeIfModal(mp);

  // 18 — Phase 2 Bank & Accounting
  const p2BankClicked = await clickFirstText(mp, ['Bank & Accounting']);
  console.log('P2 Bank clicked:', p2BankClicked);
  await mp.waitForTimeout(700);
  await dismissTour(mp);
  await snap(mp, '18-p2-bank-reconciliation.png', 'Phase 2 Bank & Accounting');
  await closeIfModal(mp);

  // 20 — Phase 2 Membership & Shares
  const p2ShareClicked = await clickFirstText(mp, ['Membership & Shares']);
  console.log('P2 Shares clicked:', p2ShareClicked);
  await mp.waitForTimeout(700);
  await dismissTour(mp);
  await snap(mp, '20-p2-share-holdings.png', 'Phase 2 Membership & Shares');
  await closeIfModal(mp);

  // 21 — Phase 3 Financial Policies
  await mp.goto(`${BASE_URL}/nidhi/app/company/setup?phase=3&lang=en&theme=default`, { waitUntil: 'domcontentloaded' });
  await mp.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  await dismissTour(mp);
  await snap(mp, '21-company-setup-phase3.png', 'Phase 3 Financial Policies (Maker)');

  // 22 — Phase 4 Products & Lifecycle Overview
  await mp.goto(`${BASE_URL}/nidhi/app/company/setup?phase=4&lang=en&theme=default`, { waitUntil: 'domcontentloaded' });
  await mp.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  await dismissTour(mp);
  await snap(mp, '22-company-setup-phase4.png', 'Phase 4 Products & Lifecycle Overview (Maker)');

  // 23 — Phase 4 Lending Scheme view
  const p4LendClicked = await clickFirstText(mp, ['Lending', 'Secured Lending', 'Loan Schemes', 'View Details']);
  console.log('P4 Lending clicked:', p4LendClicked);
  await mp.waitForTimeout(700);
  await dismissTour(mp);
  await snap(mp, '23-p4-lending-scheme.png', 'Phase 4 Lending Scheme View');
  await closeIfModal(mp);

  // 25 — Phase 5 Readiness & Release
  await mp.goto(`${BASE_URL}/nidhi/app/company/setup?phase=5&lang=en&theme=default`, { waitUntil: 'domcontentloaded' });
  await mp.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  await dismissTour(mp);
  await snap(mp, '25-company-setup-phase5.png', 'Phase 5 Readiness & Release (Maker)');

  await maker.ctx.close();

  // ==================== 2. CHECKER ====================
  const checker = await login(browser, 'nidhi_checker');
  const cp = checker.page;

  // 12 — Phase 1 Checker Review
  await cp.goto(`${BASE_URL}/nidhi/app/company/setup?phase=1&lang=en&theme=default`, { waitUntil: 'domcontentloaded' });
  await cp.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  const p1ChkClicked = await clickFirstText(cp, ['Legal Identity', 'Readiness', 'Review']);
  console.log('P1 Checker clicked:', p1ChkClicked);
  await cp.waitForTimeout(600);
  await dismissTour(cp);
  await snap(cp, '12-p1-checker-review.png', 'Phase 1 Checker Review');
  await closeIfModal(cp);

  // 19 — Phase 2 Checker Review / Task Review & Handoff
  await cp.goto(`${BASE_URL}/nidhi/app/company/setup?phase=2&lang=en&theme=default`, { waitUntil: 'domcontentloaded' });
  await cp.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  const p2ChkClicked = await clickFirstText(cp, ['Task Review & Handoff', 'Task Review', 'Branches & Staff']);
  console.log('P2 Checker clicked:', p2ChkClicked);
  await cp.waitForTimeout(600);
  await dismissTour(cp);
  await snap(cp, '19-p2-checker-limits.png', 'Phase 2 Task Review & Handoff (Checker)');
  await closeIfModal(cp);

  // 24 — Phase 4 Checker Approved View
  await cp.goto(`${BASE_URL}/nidhi/app/company/setup?phase=4&lang=en&theme=default`, { waitUntil: 'domcontentloaded' });
  await cp.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  await dismissTour(cp);
  await snap(cp, '24-p4-checker-approved.png', 'Phase 4 Products Overview (Checker)');

  await checker.ctx.close();

  // ==================== 3. SUPERADMIN (Company & Branches, Staff & Authority, Invite Modal, Grants Tab) ====================
  const admin = await login(browser, 'nidhi_superadmin');
  const ap = admin.page;

  // 07 — Company & Branches
  await ap.goto(`${BASE_URL}/nidhi/app/company?lang=en&theme=default`, { waitUntil: 'domcontentloaded' });
  await ap.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  await dismissTour(ap);
  await snap(ap, '07-company-profile.png', 'Company & Branches (Superadmin)');

  // 08 — Staff & Authority Directory
  await ap.goto(`${BASE_URL}/nidhi/app/staff?lang=en&theme=default`, { waitUntil: 'domcontentloaded' });
  await ap.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  await dismissTour(ap);
  await snap(ap, '08-staff-directory.png', 'Staff & Authority Directory (Superadmin)');

  // 16 — Create & Invite Staff modal (OPEN ONLY — never submit!)
  const invClicked = await clickFirstText(ap, ['Create & invite staff', 'Invite staff']);
  console.log('Staff invite clicked:', invClicked);
  await ap.waitForTimeout(500);
  await dismissTour(ap);
  await snap(ap, '16-p2-staff-invite.png', 'Create & Invite Staff Modal (Superadmin)');
  await ap.keyboard.press('Escape');
  await ap.waitForTimeout(400);

  // 17 — Financial Authority Grants tab
  const authTabClicked = await clickFirstText(ap, ['Financial Authority Grants']);
  console.log('Authority tab clicked:', authTabClicked);
  await ap.waitForTimeout(500);
  await dismissTour(ap);
  await snap(ap, '17-p2-authority-handover.png', 'Financial Authority Grants (Superadmin)');

  await admin.ctx.close();
} finally {
  await browser.close();
}

fs.writeFileSync(path.join(OUT_DIR, 'setup-capture-log.json'), JSON.stringify(log, null, 2));
console.log(`DONE: ${log.length} screenshots captured to ${OUT_DIR}`);
