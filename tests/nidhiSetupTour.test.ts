import assert from 'node:assert/strict';
import { test } from 'node:test';
import { en } from '../i18n/en';
import { hi } from '../i18n/hi';
import { kn } from '../i18n/kn';
import { ml } from '../i18n/ml';
import { ta } from '../i18n/ta';
import { te } from '../i18n/te';
import {
  getNidhiCustomerNavigation,
  type NidhiCustomerCapabilities,
} from '../lib/nidhi/customerNavigation';
import {
  isNidhiCustomerHttpRoute,
  isNidhiWorkspaceRoute,
  NIDHI_CUSTOMER_COMPANY_PATH,
  NIDHI_CUSTOMER_COMPANY_SETUP_PATH,
  NIDHI_CUSTOMER_TOUR_API_PATH,
} from '../lib/nidhi/edition';
import {
  buildTourSettingKey,
  buildTourStepHref,
  computeTourRollup,
  getTourStepDetailKeys,
  getTourStepsForEnvironment,
  getTourStepsForRole,
  NIDHI_SETUP_TOUR_STAGES,
  NIDHI_SETUP_TOUR_STEPS,
  resolveTourRoleProfiles,
  type TourStepProgress,
} from '../lib/nidhi/setupTourCatalog';

const LOCALES = { en, ta, hi, te, kn, ml } as const;

test('setup tour catalog has unique IDs, monotonic order, and valid routes', () => {
  const seen = new Set<string>();
  const stageIds = new Set(NIDHI_SETUP_TOUR_STAGES.map((s) => s.id));
  let prevOrder = 0;

  for (const step of NIDHI_SETUP_TOUR_STEPS) {
    assert.equal(seen.has(step.id), false, `duplicate step id: ${step.id}`);
    seen.add(step.id);
    assert.ok(step.order > prevOrder, `order must increase at ${step.id}`);
    prevOrder = step.order;
    assert.ok(stageIds.has(step.stage), `unknown stage ${step.stage} on ${step.id}`);
    assert.ok(step.routePath.startsWith('/nidhi/app'), `route must stay inside /nidhi/app: ${step.routePath}`);
    assert.ok(step.anchorSelector.length > 0, `anchor selector required on ${step.id}`);
  }
  assert.ok(NIDHI_SETUP_TOUR_STEPS.length >= 34, 'expected complete end-to-end 5-phase tour catalog');
});

test('sandbox-only tour steps are omitted when production execution is enabled', () => {
  const sandboxSteps = getTourStepsForEnvironment(false);
  const prodSteps = getTourStepsForEnvironment(true);

  assert.ok(sandboxSteps.some((s) => s.sandboxOnly === true));
  assert.equal(prodSteps.some((s) => s.sandboxOnly === true), false);
  assert.ok(prodSteps.length < sandboxSteps.length);
});

test('buildTourStepHref preserves branch, lang, theme and merges step query params', () => {
  const step = NIDHI_SETUP_TOUR_STEPS.find((s) => s.id === 'p1-legal');
  assert.ok(step);

  const href = buildTourStepHref(step, '?branch=br-1&lang=ta&theme=emerald');
  assert.ok(href.startsWith('/nidhi/app/company/setup?'));
  assert.equal(href.includes('??'), false);

  const url = new URL(`https://nidhi.test${href}`);
  assert.equal(url.searchParams.get('branch'), 'br-1');
  assert.equal(url.searchParams.get('lang'), 'ta');
  assert.equal(url.searchParams.get('theme'), 'emerald');
  assert.equal(url.searchParams.get('phase'), '1');
  assert.equal(url.searchParams.get('section'), 'legal');
});

test('all tour stage and step keys exist and are non-empty across all 6 locales', () => {
  const requiredKeys = new Set<string>();
  for (const st of NIDHI_SETUP_TOUR_STAGES) {
    requiredKeys.add(st.titleKey);
  }
  for (const step of NIDHI_SETUP_TOUR_STEPS) {
    requiredKeys.add(step.titleKey);
    requiredKeys.add(step.bodyKey);
    requiredKeys.add(step.actionHintKey);
    requiredKeys.add(step.roleTipKey);
    const detail = getTourStepDetailKeys(step);
    requiredKeys.add(detail.whereKey);
    requiredKeys.add(detail.stepsKey);
    requiredKeys.add(detail.errorKey);
    requiredKeys.add(detail.finishKey);
  }
  for (const key of [
    'whereToGoLabel',
    'stepByStepLabel',
    'onErrorLabel',
    'howToFinishLabel',
    'guideSummaryLabel',
    'tabSummary',
    'tabSteps',
    'tabErrorsFinish',
    'openScreenBtn',
    'wrongScreenNote',
    'stageGettingStarted',
    'roleBadgeSuperadmin',
    'roleBadgeMaker',
    'roleBadgeChecker',
    'roleBadgeTeller',
    'roleBadgeAdmin',
    'roleBadgeViewer',
  ]) {
    requiredKeys.add(key);
  }

  for (const [locale, dict] of Object.entries(LOCALES)) {
    const tourDict = dict.nidhi.tour as Record<string, string>;
    assert.ok(tourDict, `missing nidhi.tour in locale ${locale}`);
    for (const key of requiredKeys) {
      assert.equal(typeof tourDict[key], 'string', `missing key ${key} in locale ${locale}`);
      assert.ok(tourDict[key].trim().length > 0, `empty key ${key} in locale ${locale}`);
    }
  }
});

test('computeTourRollup never marks visited-only steps as completed (STABLE-8)', () => {
  const steps = getTourStepsForEnvironment(false);
  const progressRows: TourStepProgress[] = steps.map((s) => ({
    id: s.id,
    status: s.informational ? 'info' : 'pending',
    visited: true,
    observedSummary: null,
  }));

  const rollup = computeTourRollup(steps, progressRows);
  assert.equal(rollup.overallCompleted, 0);
  assert.ok(rollup.overallRequired > 0);
  assert.equal(rollup.nextRecommendedStepId, steps.find((s) => !s.informational)?.id ?? null);

  const firstRequiredIdx = progressRows.findIndex((r) => r.status !== 'info');
  progressRows[firstRequiredIdx] = {
    ...progressRows[firstRequiredIdx],
    status: 'completed',
  };
  const updated = computeTourRollup(steps, progressRows);
  assert.equal(updated.overallCompleted, 1);
  assert.notEqual(updated.nextRecommendedStepId, progressRows[firstRequiredIdx].id);
});

test('tour persistence key isolates state per userId and branchId', () => {
  const keyA = buildTourSettingKey('user-1', 'branch-a');
  const keyB = buildTourSettingKey('user-1', 'branch-b');
  const keyC = buildTourSettingKey('user-2', 'branch-a');

  assert.notEqual(keyA, keyB);
  assert.notEqual(keyA, keyC);
  assert.notEqual(keyB, keyC);
});

test('role-based tour filtering scopes steps per role and blocks superadmin-only routes', () => {
  const superadmin = resolveTourRoleProfiles('superadmin', { reviewer: null, teller: false }, false);
  const maker = resolveTourRoleProfiles('admin', { reviewer: 'maker', teller: false }, false);
  const checker = resolveTourRoleProfiles('admin', { reviewer: 'checker', teller: false }, false);
  const teller = resolveTourRoleProfiles('admin', { reviewer: null, teller: true }, false);
  const viewer = resolveTourRoleProfiles('superadmin', { reviewer: 'checker', teller: true }, true);

  assert.deepEqual(superadmin, ['superadmin']);
  assert.deepEqual(maker, ['maker']);
  assert.deepEqual(checker, ['checker']);
  assert.deepEqual(teller, ['teller']);
  assert.deepEqual(viewer, ['viewer']);

  const saSteps = getTourStepsForRole(false, superadmin, 'role');
  const makerSteps = getTourStepsForRole(false, maker, 'role');
  const makerAllSteps = getTourStepsForRole(false, maker, 'all');
  const checkerSteps = getTourStepsForRole(false, checker, 'role');
  const tellerSteps = getTourStepsForRole(false, teller, 'role');
  const viewerSteps = getTourStepsForRole(false, viewer, 'role');

  assert.ok(saSteps.some((s) => s.id === 'boot-company-profile'));
  assert.equal(saSteps.some((s) => s.id === 'p1-legal'), false);
  assert.equal(makerSteps.some((s) => s.requiresSuperadmin), false);
  assert.equal(makerAllSteps.some((s) => s.requiresSuperadmin), false);
  assert.equal(checkerSteps.some((s) => s.requiresSuperadmin), false);
  assert.equal(tellerSteps.some((s) => s.requiresSuperadmin), false);
  assert.equal(viewerSteps.some((s) => s.requiresSuperadmin), false);
  assert.ok(tellerSteps.some((s) => s.id === 'ops-teller-accounting'));
  assert.ok(makerSteps.some((s) => s.id === 'p1-legal'));
  assert.ok(checkerSteps.some((s) => s.id === 'p2-tasks-handoff'));

  const companyProfileStep = NIDHI_SETUP_TOUR_STEPS.find((s) => s.id === 'boot-company-profile');
  const branchesStep = NIDHI_SETUP_TOUR_STEPS.find((s) => s.id === 'boot-branches');
  assert.equal(companyProfileStep?.anchorSelector, '#panel-profile');
  assert.equal(branchesStep?.anchorSelector, '#panel-branches');
});

test('tour API route is registered in both customer and workspace allowlists', () => {
  assert.equal(isNidhiCustomerHttpRoute(NIDHI_CUSTOMER_TOUR_API_PATH, 'GET'), true);
  assert.equal(isNidhiCustomerHttpRoute(NIDHI_CUSTOMER_TOUR_API_PATH, 'POST'), true);

  const prev = {
    NODE_ENV: process.env.NODE_ENV,
    DEPLOYMENT_EDITION: process.env.DEPLOYMENT_EDITION,
    NIDHI_ENVIRONMENT: process.env.NIDHI_ENVIRONMENT,
    NIDHI_CUSTOMER_WORKSPACE: process.env.NIDHI_CUSTOMER_WORKSPACE,
    NIDHI_TENANT_ID: process.env.NIDHI_TENANT_ID,
    NIDHI_ORIGIN: process.env.NIDHI_ORIGIN,
    DATABASE_URL: process.env.DATABASE_URL,
  };

  try {
    (process.env as Record<string, string | undefined>).NODE_ENV = 'test';
    process.env.DEPLOYMENT_EDITION = 'NIDHI_CORE';
    process.env.NIDHI_ENVIRONMENT = 'sandbox';
    process.env.NIDHI_CUSTOMER_WORKSPACE = 'local_demo';
    process.env.NIDHI_TENANT_ID = 'tenant-tour-test';
    process.env.NIDHI_ORIGIN = 'http://127.0.0.1:5170';
    process.env.DATABASE_URL = 'mysql://root:root@127.0.0.1:3306/nidhi_sandbox_test';

    assert.equal(isNidhiWorkspaceRoute(NIDHI_CUSTOMER_TOUR_API_PATH, 'GET'), true);
    assert.equal(isNidhiWorkspaceRoute(NIDHI_CUSTOMER_TOUR_API_PATH, 'POST'), true);
  } finally {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete (process.env as Record<string, string | undefined>)[k];
      else (process.env as Record<string, string | undefined>)[k] = v;
    }
  }
});

test('getNidhiCustomerNavigation nests Company Setup without duplicates and filters by role', () => {
  const baseCaps: NidhiCustomerCapabilities = {
    viewDashboard: true,
    viewMembers: true,
    viewShares: true,
    viewDeposits: true,
    viewLending: true,
    viewCollections: true,
    viewTeller: true,
    viewFinance: true,
    viewGovernance: true,
    manageProfile: true,
    adminStaff: false,
    adminCompany: false,
  };
  const saCaps: NidhiCustomerCapabilities = { ...baseCaps, adminStaff: true, adminCompany: true };
  const dict = en as unknown as Parameters<typeof getNidhiCustomerNavigation>[0];
  const scope = '?branch=ho&lang=en&theme=default';

  const saNav = getNidhiCustomerNavigation(dict, saCaps, scope, {
    role: 'superadmin',
    reviewer: null,
    teller: false,
    isReadOnlyViewer: false,
  });
  const saMgmt = saNav.find((g) => g.label === en.sidebar.sections.management)!;
  const saSetup = saMgmt.items.find((i) => i.label === en.nidhi.ph1NavCompanySetup);
  assert.ok(saSetup && 'children' in saSetup && Array.isArray(saSetup.children));
  assert.equal(saSetup.children.length, 6);
  assert.equal(new Set(saSetup.children.map((c) => c.href)).size, 6);
  assert.ok(saSetup.children.some((c) => c.href === NIDHI_CUSTOMER_COMPANY_PATH + scope));
  assert.ok(saSetup.children.some((c) => c.href.startsWith(`${NIDHI_CUSTOMER_COMPANY_SETUP_PATH}?phase=1`)));
  assert.ok(saSetup.children.some((c) => c.href.startsWith(`${NIDHI_CUSTOMER_COMPANY_SETUP_PATH}?phase=5`)));
  assert.equal(saMgmt.items.some((i) => i.label === en.nidhi.ph5NavReadiness), false);
  assert.equal(saMgmt.items.some((i) => i.label === en.nidhi.customerNavStaff), true);

  const makerNav = getNidhiCustomerNavigation(dict, baseCaps, scope, {
    role: 'admin',
    reviewer: 'maker',
    teller: false,
    isReadOnlyViewer: false,
  });
  const makerMgmt = makerNav.find((g) => g.label === en.sidebar.sections.management)!;
  const makerSetup = makerMgmt.items.find((i) => i.label === en.nidhi.ph1NavCompanySetup);
  assert.ok(makerSetup && 'children' in makerSetup && Array.isArray(makerSetup.children));
  assert.equal(makerSetup.children.length, 5);
  assert.equal(makerSetup.children.some((c) => c.href === NIDHI_CUSTOMER_COMPANY_PATH + scope), false);
  assert.equal(makerMgmt.items.some((i) => i.label === en.nidhi.customerNavStaff), false);

  const tellerNav = getNidhiCustomerNavigation(dict, baseCaps, scope, {
    role: 'agent',
    reviewer: null,
    teller: true,
    isReadOnlyViewer: false,
  });
  const tellerMgmt = tellerNav.find((g) => g.label === en.sidebar.sections.management);
  assert.equal(tellerMgmt?.items.some((i) => i.label === en.nidhi.ph1NavCompanySetup) ?? false, false);
  assert.equal(tellerMgmt?.items.some((i) => i.label === en.nidhi.customerNavStaff) ?? false, false);
});
