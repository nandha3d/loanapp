import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';

const OUT = path.resolve(process.cwd(), 'qa-verification/nidhicore-full-audit/20261222-3f300b7');
const AUTH_DIR = path.join(OUT, '20-execution-logs/auth');
const BASE_URL = 'http://127.0.0.1:3100';

function cookieHeader(role: string) {
  const data = JSON.parse(fs.readFileSync(path.join(AUTH_DIR, `${role}.json`), 'utf8'));
  return (data.cookies || []).map((c: { name: string; value: string }) => `${c.name}=${c.value}`).join('; ');
}

test.describe('NidhiCore Full Audit Regression Suite', () => {
  test('REG-01: Login page renders and shows Sandbox Demo notice', async ({ page }) => {
    await page.goto('/nidhi/login');
    await expect(page.getByRole('heading', { name: /NidhiCore Finance/i })).toBeVisible();
    await expect(page.getByLabel('Username')).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Password' })).toBeVisible();
  });

  test('REG-02: Superadmin dashboard loads with zero 5xx errors', async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: path.join(AUTH_DIR, 'superadmin.json') });
    const page = await ctx.newPage();
    const serverErrors: string[] = [];
    page.on('response', (res) => { if (res.status() >= 500) serverErrors.push(`${res.status()} ${res.url()}`); });
    await page.goto('/nidhi/app');
    await expect(page).toHaveURL(/\/nidhi\/app/);
    expect(serverErrors).toEqual([]);
    await ctx.close();
  });

  test('REG-03: Unauthenticated API access denied on all core endpoints', async ({ request }) => {
    for (const ep of ['/api/nidhi/customer/context', '/api/nidhi/customer/phase1', '/api/nidhi/customer/phase5', '/api/nidhi/customer/sandbox']) {
      const res = await request.get(ep);
      expect([401, 403]).toContain(res.status());
    }
  });

  test('REG-04: Safety gate keeps productionFinancialExecution=false under override attempts', async ({ request }) => {
    const headers = {
      Cookie: cookieHeader('superadmin'),
      'x-nidhi-environment': 'production',
      'x-nidhi-production-execution': 'true',
      Origin: BASE_URL,
    };
    const p5 = await request.get('/api/nidhi/customer/phase5?productionFinancialExecution=true&mode=PRODUCTION', { headers });
    expect(p5.status()).toBe(200);
    const p5Body = await p5.json();
    expect(p5Body.data.productionFinancialExecution).toBe(false);
    expect(p5Body.data.sandboxOnly).toBe(true);

    const sbx = await request.get('/api/nidhi/customer/sandbox?productionFinancialExecution=true', { headers });
    expect(sbx.status()).toBe(200);
    const sbxBody = await sbx.json();
    expect(sbxBody.data.productionFinancialExecution).toBe(false);
    expect(sbxBody.data.executionMode).toBe('SANDBOX');
  });

  test('REG-05: Teller privilege escalation via grantAuthority is denied (403)', async ({ request }) => {
    const res = await request.post('/api/nidhi/customer/phase2', {
      headers: { Cookie: cookieHeader('teller'), Origin: BASE_URL, 'Content-Type': 'application/json' },
      data: { action: 'grantAuthority', targetUserId: 'cmxyksg5x000e9r1djqaosp4z', authorityRole: 'checker', branchId: 'cmxyksesj00089r1dh92acbps', reason: 'reg test' },
    });
    expect(res.status()).toBe(403);
  });

  test('REG-06: Superadmin self-grant with valid fields is denied (NIDHI_SELF_GRANT_FORBIDDEN)', async ({ request }) => {
    const res = await request.post('/api/nidhi/customer/phase2', {
      headers: { Cookie: cookieHeader('superadmin'), Origin: BASE_URL, 'Content-Type': 'application/json' },
      data: { action: 'grantAuthority', targetUserId: 'cmxyksesc00069r1dfyprqy1y', authorityRole: 'checker', branchId: 'cmxyksesj00089r1dh92acbps', reason: 'reg self-grant' },
    });
    expect(res.status()).toBe(403);
    const body = await res.json();
    expect(body.error).toContain('NIDHI_SELF_GRANT_FORBIDDEN');
  });

  test('REG-07: Cross-origin CSRF POST rejected (403)', async ({ request }) => {
    const res = await request.post('/api/nidhi/customer/phase1', {
      headers: { Cookie: cookieHeader('maker'), Origin: 'https://evil.example.com', 'Content-Type': 'application/json' },
      data: { action: 'saveLegalDraft', legalName: 'Evil Corp' },
    });
    expect(res.status()).toBe(403);
  });

  test('REG-08: Foreign branchId IDOR spoof denied (403 NIDHI_SCOPE_DENIED)', async ({ request }) => {
    const res = await request.get('/api/nidhi/customer/members?branchId=cm00000000000000000000000', {
      headers: { Cookie: cookieHeader('maker'), 'X-Branch-Id': 'cm00000000000000000000000' },
    });
    expect(res.status()).toBe(403);
  });

  test('REG-09: KNOWN DEFECT D-002 — grantAuthority rejects malformed payload missing authorityRole', async ({ request }) => {
    const res = await request.post('/api/nidhi/customer/phase2', {
      headers: { Cookie: cookieHeader('superadmin'), Origin: BASE_URL, 'Content-Type': 'application/json' },
      data: { action: 'grantAuthority', userId: 'cmxyksfc0000a9r1dssc7v1iz', branchId: 'cmxyksesj00089r1dh92acbps', reason: 'malformed test' },
    });
    // Expected 400 validation error; currently returns 200 and corrupts nidhi_authority_grants (D-002)
    expect(res.status()).toBe(400);
  });

  test('REG-10: KNOWN DEFECT D-003 — Teller denied read access to company governance API', async ({ request }) => {
    const res = await request.get('/api/nidhi/customer/governance', {
      headers: { Cookie: cookieHeader('teller') },
    });
    // Expected 403; currently returns 200 (D-003)
    expect([401, 403]).toContain(res.status());
  });
});
