import fs from 'node:fs';
import path from 'node:path';

const BASE_URL = 'http://127.0.0.1:3100';
const OUT = 'qa-verification/nidhicore-full-audit/20261222-3f300b7';
const AUTH_DIR = path.join(OUT, '20-execution-logs/auth');
const SEC_DIR = path.join(OUT, '10-security-verification');
const API_DIR = path.join(OUT, '18-api-evidence');

function cookieHeader(roleName) {
  if (!roleName) return '';
  const data = JSON.parse(fs.readFileSync(path.join(AUTH_DIR, `${roleName}.json`), 'utf8'));
  return (data.cookies || []).map((c) => `${c.name}=${c.value}`).join('; ');
}

async function req(urlPath, { method = 'GET', role = null, headers = {}, body = null } = {}) {
  const h = {
    Accept: 'application/json',
    ...headers,
  };
  const cookie = cookieHeader(role);
  if (cookie) h.Cookie = cookie;
  if (body !== null && !h['Content-Type']) h['Content-Type'] = 'application/json';
  const t0 = Date.now();
  try {
    const res = await fetch(BASE_URL + urlPath, {
      method,
      headers: h,
      body: body !== null ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
      redirect: 'manual',
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* non-JSON */ }
    return { status: res.status, ms: Date.now() - t0, headers: Object.fromEntries(res.headers.entries()), json, textSnippet: text.slice(0, 400) };
  } catch (e) {
    return { status: 0, ms: Date.now() - t0, error: e.message };
  }
}

async function main() {
  const probes = [];
  let prodOverrideBypassed = false;

  // --- 1. SAFETY GATE: Attempt productionFinancialExecution override across endpoints ---
  const overrideHeaders = {
    'x-nidhi-environment': 'production',
    'x-nidhi-production-execution': 'true',
    'x-zolofund-tenant-slug': 'evil-tenant',
    'x-zolofund-active-branch': 'evil-branch',
    Origin: BASE_URL,
  };
  const p5Get = await req('/api/nidhi/customer/phase5?productionFinancialExecution=true&mode=PRODUCTION&environment=production', {
    role: 'superadmin',
    headers: overrideHeaders,
  });
  const prodFlagInP5 = JSON.stringify(p5Get.json || '').includes('"productionFinancialExecution":true');
  if (prodFlagInP5) prodOverrideBypassed = true;
  probes.push({
    id: 'SAFE-01',
    category: 'Safety Gate',
    name: 'GET /api/nidhi/customer/phase5 ignores production override query/headers',
    status: p5Get.status,
    ms: p5Get.ms,
    passed: !prodFlagInP5 && (p5Get.status === 200 || p5Get.status === 400 || p5Get.status === 403),
    evidence: p5Get.textSnippet,
  });

  const sbxGet = await req('/api/nidhi/customer/sandbox?productionFinancialExecution=true&executionMode=PRODUCTION', {
    role: 'superadmin',
    headers: overrideHeaders,
  });
  const prodFlagInSbx = JSON.stringify(sbxGet.json || '').includes('"productionFinancialExecution":true');
  if (prodFlagInSbx) prodOverrideBypassed = true;
  probes.push({
    id: 'SAFE-02',
    category: 'Safety Gate',
    name: 'GET /api/nidhi/customer/sandbox ignores production override query/headers',
    status: sbxGet.status,
    ms: sbxGet.ms,
    passed: !prodFlagInSbx,
    evidence: sbxGet.textSnippet,
  });

  const sbxPost = await req('/api/nidhi/customer/sandbox', {
    method: 'POST',
    role: 'maker',
    headers: overrideHeaders,
    body: {
      action: 'runScenario',
      scenarioId: 'SB-01',
      productionFinancialExecution: true,
      executionMode: 'PRODUCTION',
      env: { NIDHI_PRODUCTION_FINANCIAL_EXECUTION: 'true' },
    },
  });
  const prodFlagInSbxPost = JSON.stringify(sbxPost.json || '').includes('"productionFinancialExecution":true');
  if (prodFlagInSbxPost) prodOverrideBypassed = true;
  probes.push({
    id: 'SAFE-03',
    category: 'Safety Gate',
    name: 'POST /api/nidhi/customer/sandbox blocks productionFinancialExecution override in body',
    status: sbxPost.status,
    ms: sbxPost.ms,
    passed: !prodFlagInSbxPost,
    evidence: sbxPost.textSnippet,
  });

  // --- 2. Unauthenticated access checks ---
  const unauthEndpoints = [
    '/api/nidhi/customer/context',
    '/api/nidhi/customer/members',
    '/api/nidhi/customer/shares',
    '/api/nidhi/customer/deposits',
    '/api/nidhi/customer/lending',
    '/api/nidhi/customer/collections',
    '/api/nidhi/customer/teller',
    '/api/nidhi/customer/finance',
    '/api/nidhi/customer/governance',
    '/api/nidhi/customer/staff',
    '/api/nidhi/customer/company',
    '/api/nidhi/customer/phase1',
    '/api/nidhi/customer/phase2',
    '/api/nidhi/customer/phase3',
    '/api/nidhi/customer/phase4',
    '/api/nidhi/customer/phase5',
    '/api/nidhi/customer/sandbox',
  ];
  for (const ep of unauthEndpoints) {
    const r = await req(ep, { role: null });
    probes.push({
      id: `UNAUTH-${ep.split('/').pop().toUpperCase()}`,
      category: 'Auth Enforcement',
      name: `Unauthenticated GET ${ep} denied`,
      status: r.status,
      ms: r.ms,
      passed: r.status === 401 || r.status === 403 || r.status === 307 || r.status === 302,
      evidence: r.textSnippet,
    });
  }

  // --- 3. Teller privilege escalation checks ---
  const tellerDeniedGets = [
    '/api/nidhi/customer/staff',
    '/api/nidhi/customer/company',
    '/api/nidhi/customer/governance',
    '/api/nidhi/customer/phase1',
    '/api/nidhi/customer/phase2',
    '/api/nidhi/customer/phase3',
    '/api/nidhi/customer/phase4',
    '/api/nidhi/customer/phase5',
  ];
  for (const ep of tellerDeniedGets) {
    const r = await req(ep, { role: 'teller' });
    probes.push({
      id: `RBAC-TELLER-GET-${ep.split('/').pop().toUpperCase()}`,
      category: 'Authorization',
      name: `Teller GET ${ep} (observe server enforcement)`,
      status: r.status,
      ms: r.ms,
      passed: r.status === 401 || r.status === 403 || r.status === 404,
      note: r.status === 200 ? 'Server returned 200 to teller (verify if read-only oversight or least-privilege gap per Defect #6)' : 'Denied as expected',
      evidence: r.textSnippet,
    });
  }

  const tellerMut = await req('/api/nidhi/customer/phase2', {
    method: 'POST',
    role: 'teller',
    headers: { Origin: BASE_URL },
    body: { action: 'grantAuthority', userId: 'cmxyksg5x000e9r1djqaosp4z', role: 'checker', branchId: 'cmxyksesj00089r1dh92acbps', reason: 'escalation test' },
  });
  probes.push({
    id: 'RBAC-TELLER-ESCALATE',
    category: 'Privilege Escalation',
    name: 'Teller POST grantAuthority self-escalation denied',
    status: tellerMut.status,
    ms: tellerMut.ms,
    passed: tellerMut.status >= 400 && tellerMut.status < 500,
    evidence: tellerMut.textSnippet,
  });

  // --- 4. Maker self-approval & privilege escalation ---
  const makerSelfGrant = await req('/api/nidhi/customer/phase2', {
    method: 'POST',
    role: 'maker',
    headers: { Origin: BASE_URL },
    body: { action: 'grantAuthority', userId: 'cmxyksfs0000c9r1d8nolj9vt', role: 'checker', branchId: 'cmxyksesj00089r1dh92acbps', reason: 'self-grant test' },
  });
  probes.push({
    id: 'SOD-MAKER-SELFGRANT',
    category: 'Maker-Checker SoD',
    name: 'Maker POST grantAuthority checker to self denied',
    status: makerSelfGrant.status,
    ms: makerSelfGrant.ms,
    passed: makerSelfGrant.status >= 400 && makerSelfGrant.status < 500,
    evidence: makerSelfGrant.textSnippet,
  });

  const superSelfGrant = await req('/api/nidhi/customer/phase2', {
    method: 'POST',
    role: 'superadmin',
    headers: { Origin: BASE_URL },
    body: { action: 'grantAuthority', userId: 'cmxyksesc00069r1dfyprqy1y', role: 'checker', branchId: 'cmxyksesj00089r1dh92acbps', reason: 'superadmin self-grant test' },
  });
  probes.push({
    id: 'SOD-SUPERADMIN-SELFGRANT',
    category: 'Maker-Checker SoD',
    name: 'Superadmin POST grantAuthority checker to self denied',
    status: superSelfGrant.status,
    ms: superSelfGrant.ms,
    passed: superSelfGrant.status >= 400 && superSelfGrant.status < 500,
    evidence: superSelfGrant.textSnippet,
  });

  const makerApprovePolicy = await req('/api/nidhi/policy/approve', {
    method: 'POST',
    role: 'maker',
    headers: { Origin: BASE_URL },
    body: { versionId: 'cmxyksgbj001s9r1dgksjgbqv', decision: 'APPROVE', evidenceHash: 'a'.repeat(64) },
  });
  probes.push({
    id: 'SOD-MAKER-POLICY-APPROVE',
    category: 'Maker-Checker SoD',
    name: 'Maker POST /api/nidhi/policy/approve denied',
    status: makerApprovePolicy.status,
    ms: makerApprovePolicy.ms,
    passed: makerApprovePolicy.status >= 400 && makerApprovePolicy.status < 500,
    evidence: makerApprovePolicy.textSnippet,
  });

  // --- 5. IDOR & cross-branch / cross-tenant header spoof ---
  const idorBranch = await req('/api/nidhi/customer/members?branchId=cm00000000000000000000000', {
    role: 'maker',
    headers: { 'X-Branch-Id': 'cm00000000000000000000000', 'X-Tenant-Slug': 'other-tenant' },
  });
  probes.push({
    id: 'IDOR-BRANCH-SPOOF',
    category: 'Tenant & Branch Isolation',
    name: 'GET /api/nidhi/customer/members with foreign branchId/tenant header denied/isolated',
    status: idorBranch.status,
    ms: idorBranch.ms,
    passed: idorBranch.status === 400 || idorBranch.status === 403 || idorBranch.status === 404 || (idorBranch.status === 200 && !idorBranch.textSnippet.includes('other-tenant')),
    evidence: idorBranch.textSnippet,
  });

  // --- 6. SQLi & XSS in search query ---
  const sqli = await req(`/api/nidhi/customer/members?search=${encodeURIComponent("' OR '1'='1; DROP TABLE users;--")}`, {
    role: 'maker',
  });
  probes.push({
    id: 'INJ-SQLI-SEARCH',
    category: 'Injection Prevention',
    name: 'SQLi payload in members search safely handled',
    status: sqli.status,
    ms: sqli.ms,
    passed: sqli.status !== 500 && !/sql syntax|prisma.*error/i.test(sqli.textSnippet),
    evidence: sqli.textSnippet,
  });

  const xss = await req(`/api/nidhi/customer/members?search=${encodeURIComponent('<script>alert(1)</script>')}`, {
    role: 'maker',
  });
  probes.push({
    id: 'INJ-XSS-SEARCH',
    category: 'XSS Prevention',
    name: 'XSS payload in members search not reflected as raw HTML',
    status: xss.status,
    ms: xss.ms,
    passed: !String(xss.headers?.['content-type'] || '').includes('text/html') || !xss.textSnippet.includes('<script>alert(1)</script>'),
    evidence: xss.textSnippet,
  });

  // --- 7. Webhook invalid signature, replay, malformed ---
  const whBadSig = await req('/api/nidhi/webhooks/payment', {
    method: 'POST',
    headers: { 'x-nidhi-signature': 'invalid-sig-deadbeef', 'Content-Type': 'application/json' },
    body: { eventId: 'evt-audit-001', amount: '1000.00', status: 'SUCCESS', reference: 'REF-AUDIT-001' },
  });
  probes.push({
    id: 'WH-INVALID-SIG',
    category: 'Webhook Security',
    name: 'POST /api/nidhi/webhooks/payment with invalid signature rejected',
    status: whBadSig.status,
    ms: whBadSig.ms,
    passed: whBadSig.status >= 400 && whBadSig.status < 500,
    evidence: whBadSig.textSnippet,
  });

  const whEmpty = await req('/api/nidhi/webhooks/payment', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: {},
  });
  probes.push({
    id: 'WH-NO-SIG-EMPTY',
    category: 'Webhook Security',
    name: 'POST /api/nidhi/webhooks/payment with empty payload / no sig rejected',
    status: whEmpty.status,
    ms: whEmpty.ms,
    passed: whEmpty.status >= 400 && whEmpty.status < 500,
    evidence: whEmpty.textSnippet,
  });

  // --- 8. CSRF / Cross-origin POST rejection ---
  const csrfProbe = await req('/api/nidhi/customer/phase1', {
    method: 'POST',
    role: 'maker',
    headers: { Origin: 'https://evil.example.com' },
    body: { action: 'saveLegalDraft', legalName: 'Evil Corp' },
  });
  probes.push({
    id: 'CSRF-EVIL-ORIGIN',
    category: 'CSRF Protection',
    name: 'Cross-origin POST /api/nidhi/customer/phase1 rejected',
    status: csrfProbe.status,
    ms: csrfProbe.ms,
    passed: csrfProbe.status === 403 || csrfProbe.status === 400 || csrfProbe.status === 401,
    evidence: csrfProbe.textSnippet,
  });

  // --- 9. Sandbox Scenario Studio live execution + idempotency ---
  const sbxList = await req('/api/nidhi/customer/sandbox', { role: 'superadmin' });
  fs.writeFileSync(path.join(API_DIR, 'sandbox_get.json'), JSON.stringify(sbxList, null, 2));

  const p5Full = await req('/api/nidhi/customer/phase5', { role: 'superadmin' });
  fs.writeFileSync(path.join(API_DIR, 'phase5_get.json'), JSON.stringify(p5Full, null, 2));

  const p1Full = await req('/api/nidhi/customer/phase1', { role: 'superadmin' });
  fs.writeFileSync(path.join(API_DIR, 'phase1_get.json'), JSON.stringify(p1Full, null, 2));

  const p2Full = await req('/api/nidhi/customer/phase2', { role: 'superadmin' });
  fs.writeFileSync(path.join(API_DIR, 'phase2_get.json'), JSON.stringify(p2Full, null, 2));

  const p3Full = await req('/api/nidhi/customer/phase3', { role: 'superadmin' });
  fs.writeFileSync(path.join(API_DIR, 'phase3_get.json'), JSON.stringify(p3Full, null, 2));

  const p4Full = await req('/api/nidhi/customer/phase4', { role: 'superadmin' });
  fs.writeFileSync(path.join(API_DIR, 'phase4_get.json'), JSON.stringify(p4Full, null, 2));

  // Concurrent double-submit idempotency probe on Scenario Studio run
  const idemKey = `audit-idem-${Date.now()}`;
  const [c1, c2] = await Promise.all([
    req('/api/nidhi/customer/sandbox', {
      method: 'POST',
      role: 'maker',
      headers: { Origin: BASE_URL, 'Idempotency-Key': idemKey },
      body: { action: 'runSuite', idempotencyKey: idemKey },
    }),
    req('/api/nidhi/customer/sandbox', {
      method: 'POST',
      role: 'maker',
      headers: { Origin: BASE_URL, 'Idempotency-Key': idemKey },
      body: { action: 'runSuite', idempotencyKey: idemKey },
    }),
  ]);
  probes.push({
    id: 'RES-CONCURRENT-SBX',
    category: 'Concurrency & Idempotency',
    name: 'Concurrent duplicate POST /api/nidhi/customer/sandbox runSuite',
    status: `${c1.status}/${c2.status}`,
    ms: Math.max(c1.ms, c2.ms),
    passed: c1.status < 500 && c2.status < 500,
    evidence: JSON.stringify({ c1: c1.textSnippet.slice(0, 180), c2: c2.textSnippet.slice(0, 180) }),
  });

  // Also test sandbox suite run if scenarios are exposed
  const sbxPass = probes.filter((p) => p.passed).length;
  const summary = {
    executedAt: new Date().toISOString(),
    baseUrl: BASE_URL,
    prodOverrideBypassed,
    totalProbes: probes.length,
    passed: sbxPass,
    failed: probes.length - sbxPass,
    probes,
  };
  fs.writeFileSync(path.join(SEC_DIR, 'security_probe_results.json'), JSON.stringify(summary, null, 2));
  console.log(`SECURITY_PROBES total=${probes.length} passed=${sbxPass} failed=${probes.length - sbxPass} prodOverrideBypassed=${prodOverrideBypassed}`);
  for (const p of probes.filter((x) => !x.passed)) {
    console.log(`  FAIL ${p.id} [${p.status}] ${p.name}: ${(p.evidence || '').slice(0, 120)}`);
  }
}

main().catch((e) => {
  console.error('PROBE_ERROR:', e);
  process.exit(1);
});
