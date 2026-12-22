import './helpers/apiClient';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { hash } from 'bcryptjs';
import prisma from '../../lib/db';
import { grantNidhiFinancialAuthority } from '../../lib/nidhi/authority';
import { applyNidhiDepositAccount } from '../../lib/nidhi/deposits/accounts';
import { quoteNidhiDeposit } from '../../lib/nidhi/deposits/products';
import {
  NIDHI_APP_TYPE,
  NIDHI_CUSTOMER_WORKSPACE_FLAG,
} from '../../lib/nidhi/edition';
import { approveOperatingStatusChange, proposeOperatingStatusChange } from '../../lib/nidhi/orgLifecycle';
import {
  exportLegalIdentityAuditBundle,
  getPhase1SetupOverview,
  proposeWorkingDayCalendar,
  reviewApplicabilityRevision,
  reviewFinancialReserveRevision,
  reviewLegalIdentityRevision,
  reviewWorkingDayCalendar,
  saveLegalIdentityDraft,
  saveOrSubmitApplicabilityRevision,
  saveOrSubmitFinancialReserveRevision,
  submitLegalIdentityRevision,
} from '../../lib/nidhi/phase1Setup';
import { deriveSecondPrecedingYearMonth } from '../../lib/nidhi/phase1Calculators';
import type { NidhiPolicyActor } from '../../lib/nidhi/policyStore';
import { evaluateStatutoryCompliance } from '../../lib/nidhi/regulatory/evaluator';
import { proposeClauseRevision, publishRegulatoryBundle, reviewClauseRevision } from '../../lib/nidhi/regulatory/bundleService';
import { STARTER_STATUTORY_CLAUSES } from '../../lib/nidhi/regulatory/clauseCatalogue';
import { importRegulatorySourceArtifact, reviewRegulatorySourceArtifact } from '../../lib/nidhi/regulatory/sourceLibrary';
import { seedPhase1MultiBranchBaseline } from './helpers/phase1TestSeed';

function sha(val: string) {
  return createHash('sha256').update(val).digest('hex');
}

async function seedEvidence(actor: NidhiPolicyActor, subjectRef: string, suffix: string) {
  const bytes = Buffer.from(`%PDF-1.4\n% ${subjectRef}-${suffix}\n%%EOF\n`, 'utf8');
  return prisma.nidhiEncryptedEvidence.create({
    data: {
      tenantId: actor.tenantId,
      appType: NIDHI_APP_TYPE,
      branchId: actor.branchId,
      category: 'DOCUMENT',
      subjectRef,
      revision: suffix,
      mimeType: 'application/pdf',
      sizeBytes: bytes.length,
      checksumSha256: sha(bytes.toString('utf8')),
      encryptedContent: bytes.toString('base64'),
      uploadedById: actor.userId,
    },
  });
}

test('Phase 1 Company Foundation & Statutory Setup Migrated DB Suite (All Sections, Triggers, Multi-Branch, Isolation, Deposit Hold)', async () => {
  const tenantId = `ph1-db-${Date.now().toString(36)}`;
  const tenantB = `ph1-db-b-${Date.now().toString(36)}`;
  const appType = NIDHI_APP_TYPE;
  const businessDate = '2026-12-15';
  const secPrevMonth = deriveSecondPrecedingYearMonth(businessDate); // 2026-10
  const lastWorkingDay = `${secPrevMonth}-30`;

  process.env.DEPLOYMENT_EDITION = 'NIDHI_CORE';
  process.env.NIDHI_ENVIRONMENT = 'sandbox';
  process.env.NIDHI_TENANT_ID = tenantId;
  process.env.NIDHI_ORIGIN = 'http://127.0.0.1:3131';
  process.env.NIDHI_CUSTOMER_WORKSPACE = 'local_demo';
  process.env.NIDHI_ISOLATED_TEST_MODE = '1';

  await prisma.tenant.createMany({
    data: [
      { id: tenantId, name: 'Navodaya Phase1 Nidhi Ltd', slug: tenantId, status: 'active' },
      { id: tenantB, name: 'Tenant B Nidhi Ltd', slug: tenantB, status: 'active' },
    ],
  });
  await prisma.appSetting.createMany({
    data: [
      { tenantId, key: NIDHI_CUSTOMER_WORKSPACE_FLAG, value: '1', group: 'features' },
      { tenantId: tenantB, key: NIDHI_CUSTOMER_WORKSPACE_FLAG, value: '1', group: 'features' },
    ],
  });
  await prisma.tenantSubscription.createMany({
    data: [
      { tenantId, status: 'active', plan: 'pro', premiumAccountingEnabled: true, enabledModules: '["microlending"]' },
      { tenantId: tenantB, status: 'active', plan: 'pro', premiumAccountingEnabled: true, enabledModules: '["microlending"]' },
    ],
  });

  const pwHash = await hash('Ph1Pass#2026', 8);
  const brHo = await prisma.branch.create({
    data: { id: `br-ho-${randomUUID().slice(0, 8)}`, tenantId, name: 'Chennai Head Office', code: 'HO', status: 'active', enabledModules: 'microlending' },
  });
  const brMadurai = await prisma.branch.create({
    data: { id: `br-mdu-${randomUUID().slice(0, 8)}`, tenantId, name: 'Madurai Branch', code: 'MDU', status: 'active', enabledModules: 'microlending' },
  });
  const brB = await prisma.branch.create({
    data: { id: `br-b-${randomUUID().slice(0, 8)}`, tenantId: tenantB, name: 'Tenant B HO', code: 'BHO', status: 'active', enabledModules: 'microlending' },
  });

  const maker = await prisma.user.create({
    data: { id: `u-mk-${randomUUID().slice(0, 8)}`, tenantId, appType, branchId: brHo.id, name: 'Phase1 Maker', username: `mk_${tenantId}`, email: `mk@${tenantId}.local`, phone: '9870001001', passwordHash: pwHash, role: 'superadmin', status: 'active' },
  });
  const checker = await prisma.user.create({
    data: { id: `u-ck-${randomUUID().slice(0, 8)}`, tenantId, appType, branchId: brHo.id, name: 'Phase1 Checker', username: `ck_${tenantId}`, email: `ck@${tenantId}.local`, phone: '9870001002', passwordHash: pwHash, role: 'superadmin', status: 'active' },
  });
  const viewer = await prisma.user.create({
    data: { id: `u-vw-${randomUUID().slice(0, 8)}`, tenantId, appType, branchId: brHo.id, name: 'Phase1 Viewer', username: `vw_${tenantId}`, email: `vw@${tenantId}.local`, phone: '9870001003', passwordHash: pwHash, role: 'demo_viewer', status: 'active' },
  });
  const makerB = await prisma.user.create({
    data: { id: `u-mkb-${randomUUID().slice(0, 8)}`, tenantId: tenantB, appType, branchId: brB.id, name: 'Tenant B Maker', username: `mkb_${tenantB}`, email: `mkb@${tenantB}.local`, phone: '9870001099', passwordHash: pwHash, role: 'admin', status: 'active' },
  });
  const checkerB = await prisma.user.create({
    data: { id: `u-ckb-${randomUUID().slice(0, 8)}`, tenantId: tenantB, appType, branchId: brB.id, name: 'Tenant B Checker', username: `ckb_${tenantB}`, email: `ckb@${tenantB}.local`, phone: '9870001098', passwordHash: pwHash, role: 'superadmin', status: 'active' },
  });

  process.env.NIDHI_POLICY_MAKER_ID = maker.id;
  process.env.NIDHI_POLICY_CHECKER_ID = checker.id;

  await grantNidhiFinancialAuthority({ tenantId, appType, userId: checker.id, role: 'superadmin' }, { targetUserId: maker.id, authorityRole: 'maker', branchId: brHo.id, reason: 'ph1' });
  await grantNidhiFinancialAuthority({ tenantId, appType, userId: checker.id, role: 'superadmin' }, { targetUserId: maker.id, authorityRole: 'maker', branchId: brMadurai.id, reason: 'ph1-mdu' });
  await grantNidhiFinancialAuthority({ tenantId, appType, userId: maker.id, role: 'superadmin' }, { targetUserId: checker.id, authorityRole: 'checker', branchId: brHo.id, reason: 'ph1' });
  process.env.NIDHI_TENANT_ID = tenantB;
  await grantNidhiFinancialAuthority({ tenantId: tenantB, appType, userId: checkerB.id, role: 'superadmin' }, { targetUserId: makerB.id, authorityRole: 'maker', branchId: brB.id, reason: 'ph1-b' });
  process.env.NIDHI_TENANT_ID = tenantId;

  const makerActor: NidhiPolicyActor = { tenantId, appType, branchId: brHo.id, userId: maker.id, role: 'superadmin' };
  const makerMduActor: NidhiPolicyActor = { tenantId, appType, branchId: brMadurai.id, userId: maker.id, role: 'superadmin' };
  const checkerActor: NidhiPolicyActor = { tenantId, appType, branchId: brHo.id, userId: checker.id, role: 'superadmin' };
  const viewerActor: NidhiPolicyActor = { tenantId, appType, branchId: brHo.id, userId: viewer.id, role: 'demo_viewer' };
  const makerBActor: NidhiPolicyActor = { tenantId: tenantB, appType, branchId: brB.id, userId: makerB.id, role: 'admin' };

  const { mem1, seededJournalIds } = await seedPhase1MultiBranchBaseline({
    tenantId,
    brHoId: brHo.id,
    brSecondId: brMadurai.id,
    makerId: maker.id,
    checkerId: checker.id,
    businessDate,
    lastWorkingDay,
  });

  // ── 0. Initial NOT_STARTED / UNRESOLVED readiness check + Read-Only Viewer mutation block ──
  const initialOverview = await getPhase1SetupOverview(makerActor, businessDate);
  assert.equal(initialOverview.readiness.overallReadiness, 'NOT_STARTED');
  assert.equal(initialOverview.readiness.passedSections, 0);
  assert.equal(initialOverview.readiness.productionFinancialExecution, false);
  assert.equal(initialOverview.readiness.productionAuthorizationStatus, 'NOT_AUTHORIZED');
  await assert.rejects(
    () =>
      saveLegalIdentityDraft(viewerActor, {
        legalName: 'Viewer Attempt',
        registrationType: 'CIN',
        registrationNumber: 'SYNTHPH1VIEWER',
        incorporationDate: '2017-06-15',
        registeredAddress: '12 Anna Salai',
        registeredState: 'Tamil Nadu',
        registeredDistrict: 'Chennai',
        registeredPin: '600001',
        fiscalYearStartMonth: 4,
        timezone: 'Asia/Kolkata',
        directors: [],
        evidenceLinks: [],
      }),
    /NIDHI_DEMO_READ_ONLY|NIDHI_POLICY_AUTHORITY_DENIED/,
  );

  // ── 1. Section 01: Legal Identity (Draft, Incomplete Block, Return, Duplicate CIN Lock, Resubmit, Checker Approve, Trigger Immutability) ──
  const evInc = await seedEvidence(makerActor, 'ph1-inc', 'v1');
  const evMoa = await seedEvidence(makerActor, 'ph1-moa', 'v1');
  const evOff = await seedEvidence(makerActor, 'ph1-off', 'v1');
  const evBrd = await seedEvidence(makerActor, 'ph1-brd', 'v1');

  const draft1 = await saveLegalIdentityDraft(makerActor, {
    legalName: 'Navodaya Phase1 Nidhi Ltd',
    registrationType: 'CIN',
    registrationNumber: '  u65990tn2017plc116234 ',
    incorporationDate: '2017-06-15',
    registeredAddress: '12 Anna Salai, Guindy',
    registeredState: 'Tamil Nadu',
    registeredDistrict: 'Chennai',
    registeredPin: '600032',
    fiscalYearStartMonth: 4,
    timezone: 'Asia/Kolkata',
    supportEmail: 'ops@navodaya.sandbox',
    supportPhone: '+91-44-22334455',
    directors: [],
    evidenceLinks: [{ purpose: 'INCORPORATION_CERTIFICATE', label: 'COI', artifactId: evInc.id }],
    effectiveFrom: businessDate,
  });
  await assert.rejects(() => submitLegalIdentityRevision(makerActor, draft1.id, businessDate), /NIDHI_DIRECTORS_REQUIRED/);

  const draft1Full = await saveLegalIdentityDraft(makerActor, {
    revisionId: draft1.id,
    legalName: 'Navodaya Phase1 Nidhi Ltd',
    registrationType: 'CIN',
    registrationNumber: 'U65990TN2017PLC116234',
    incorporationDate: '2017-06-15',
    registeredAddress: '12 Anna Salai, Guindy',
    registeredState: 'Tamil Nadu',
    registeredDistrict: 'Chennai',
    registeredPin: '600032',
    fiscalYearStartMonth: 4,
    timezone: 'Asia/Kolkata',
    supportEmail: 'ops@navodaya.sandbox',
    supportPhone: '+91-44-22334455',
    directors: [{ fullName: 'Sundar Rajan', role: 'MANAGING_DIRECTOR', dinOrRef: 'DIN00112233', appointedOn: '2017-06-15' }],
    evidenceLinks: [
      { purpose: 'INCORPORATION_CERTIFICATE', label: 'COI PDF', artifactId: evInc.id },
      { purpose: 'MOA_AOA', label: 'MOA AOA PDF', artifactId: evMoa.id },
      { purpose: 'REGISTERED_OFFICE', label: 'Office Lease PDF', artifactId: evOff.id },
      { purpose: 'BOARD_AUTHORITY', label: 'Board Resolution PDF', artifactId: evBrd.id },
    ],
    effectiveFrom: businessDate,
  });
  const sub1 = await submitLegalIdentityRevision(makerActor, draft1Full.id, businessDate);
  // Maker cannot self-approve
  await assert.rejects(
    () =>
      reviewLegalIdentityRevision(makerActor, {
        revisionId: sub1.submitted.id,
        expectedRevisionNumber: sub1.submitted.revisionNumber,
        action: 'APPROVE',
        notes: 'Self-approve test',
      }),
    /NIDHI_SELF_APPROVAL_PROHIBITED|NIDHI_POLICY_AUTHORITY_DENIED/,
  );

  // Checker returns Rev 1 with feedback
  const ret1 = await reviewLegalIdentityRevision(checkerActor, {
    revisionId: sub1.submitted.id,
    expectedRevisionNumber: sub1.submitted.revisionNumber,
    action: 'RETURN',
    notes: 'Include support landline and verify address',
  });
  assert.equal(ret1.status, 'RETURNED');

  // Maker creates Rev 2, submits, Checker approves
  const draft2 = await saveLegalIdentityDraft(makerActor, {
    legalName: 'Navodaya Phase1 Nidhi Ltd',
    registrationType: 'CIN',
    registrationNumber: 'U65990TN2017PLC116234',
    incorporationDate: '2017-06-15',
    registeredAddress: '12 Anna Salai, Guindy Industrial Estate',
    registeredState: 'Tamil Nadu',
    registeredDistrict: 'Chennai',
    registeredPin: '600032',
    fiscalYearStartMonth: 4,
    timezone: 'Asia/Kolkata',
    directors: [{ fullName: 'Sundar Rajan', role: 'MANAGING_DIRECTOR', dinOrRef: 'DIN00112233', appointedOn: '2017-06-15' }],
    evidenceLinks: [
      { purpose: 'INCORPORATION_CERTIFICATE', label: 'COI PDF', artifactId: evInc.id },
      { purpose: 'MOA_AOA', label: 'MOA AOA PDF', artifactId: evMoa.id },
      { purpose: 'REGISTERED_OFFICE', label: 'Office Lease PDF', artifactId: evOff.id },
      { purpose: 'BOARD_AUTHORITY', label: 'Board Resolution PDF', artifactId: evBrd.id },
    ],
    effectiveFrom: businessDate,
  });
  const sub2 = await submitLegalIdentityRevision(makerActor, draft2.id, businessDate);
  const appr2 = await reviewLegalIdentityRevision(checkerActor, {
    revisionId: sub2.submitted.id,
    expectedRevisionNumber: sub2.submitted.revisionNumber,
    action: 'APPROVE',
    notes: 'All COI, MOA/AOA, office & board evidence verified.',
  });
  assert.equal(appr2.status, 'APPROVED');

  // Immutability check: duplicate approval throws ALREADY_DECIDED, raw SQL update rejected by trigger
  await assert.rejects(
    () =>
      reviewLegalIdentityRevision(checkerActor, {
        revisionId: appr2.id,
        expectedRevisionNumber: appr2.revisionNumber,
        action: 'APPROVE',
        notes: 'Duplicate click check',
      }),
    /NIDHI_APPROVAL_ALREADY_DECIDED/,
  );
  await assert.rejects(
    () =>
      prisma.$executeRawUnsafe(
        `UPDATE nidhi_company_legal_revisions SET legal_name = 'TAMPERED' WHERE id = '${appr2.id}'`,
      ),
  );

  // Normalized duplicate CIN in Tenant B must be blocked by NidhiRegistrationIdentifierRegistry!
  process.env.NIDHI_TENANT_ID = tenantB;
  const evIncB = await seedEvidence(makerBActor, 'ph1-inc-b', 'v1');
  const draftB = await saveLegalIdentityDraft(makerBActor, {
    legalName: 'Tenant B Duplicate Attempt',
    registrationType: 'CIN',
    registrationNumber: 'u65990tn 2017plc116234',
    incorporationDate: '2018-01-01',
    registeredAddress: '99 Mount Road',
    registeredState: 'Tamil Nadu',
    registeredDistrict: 'Chennai',
    registeredPin: '600002',
    fiscalYearStartMonth: 4,
    timezone: 'Asia/Kolkata',
    directors: [{ fullName: 'Tenant B Dir', role: 'DIRECTOR', dinOrRef: 'DIN9988', appointedOn: '2018-01-01' }],
    evidenceLinks: [
      { purpose: 'INCORPORATION_CERTIFICATE', label: 'COI', artifactId: evIncB.id },
      { purpose: 'MOA_AOA', label: 'MOA', artifactId: evIncB.id },
      { purpose: 'REGISTERED_OFFICE', label: 'OFF', artifactId: evIncB.id },
      { purpose: 'BOARD_AUTHORITY', label: 'BRD', artifactId: evIncB.id },
    ],
    effectiveFrom: businessDate,
  });
  await assert.rejects(() => submitLegalIdentityRevision(makerBActor, draftB.id, businessDate), /NIDHI_REG_NUMBER_DUPLICATE/);

  // Cross-tenant isolation: Tenant B cannot inspect Tenant A audit bundle
  await assert.rejects(() => exportLegalIdentityAuditBundle(makerBActor, tenantId), /NIDHI_SCOPE_DENIED/);
  await prisma.tenant.update({ where: { id: tenantB }, data: { status: 'inactive', deletedAt: new Date() } });
  process.env.NIDHI_TENANT_ID = tenantId;
  const auditBundle = await exportLegalIdentityAuditBundle(checkerActor);
  assert.ok(auditBundle.revisions.length >= 2);
  assert.equal(auditBundle.productionFinancialExecution, false);

  // ── 2. Section 02: WP29 Sources + Statutory Applicability (Tri-State + Cohort) ──
  const pdf = Buffer.from('%PDF-1.4\n% Nidhi Rules 2014 Official Gazette\n%%EOF\n', 'utf8');
  const art = await importRegulatorySourceArtifact(makerActor, {
    sourceCode: 'SRC-PH1-2014',
    title: 'Nidhi Rules, 2014',
    issuer: 'Ministry of Corporate Affairs',
    notificationNumber: 'G.S.R. 258(E)',
    language: 'en',
    sourceClass: 'PRINCIPAL_RULES',
    notificationDate: '2014-03-31',
    commencementDate: '2014-04-01',
    originalUrl: 'https://thc.nic.in/Central%20Governmental%20Rules/Nidhi%20Rules%2C2014.pdf',
    finalUrl: 'https://thc.nic.in/Central%20Governmental%20Rules/Nidhi%20Rules%2C2014.pdf',
    httpStatus: 200,
    contentType: 'application/pdf',
    contentBase64: pdf.toString('base64'),
    pageCount: 1,
    verifiedPages: [{ page: 1, label: 'Rule 1', excerpt: 'Short title and commencement' }],
  });
  // Grant delegatedSourceApproval on the sandbox checker for simulation source review (P1-R01).
  const grantsRow = await prisma.appSetting.findUnique({
    where: { tenantId_key: { tenantId: checkerActor.tenantId, key: 'nidhi_authority_grants' } },
  });
  if (grantsRow?.value) {
    const parsedGrants = JSON.parse(grantsRow.value) as Array<Record<string, unknown>>;
    for (const g of parsedGrants) {
      if (g.userId === checkerActor.userId && g.role === 'checker') {
        g.delegatedSourceApproval = true;
      }
    }
    await prisma.appSetting.update({
      where: { tenantId_key: { tenantId: checkerActor.tenantId, key: 'nidhi_authority_grants' } },
      data: { value: JSON.stringify(parsedGrants) },
    });
  }
  await reviewRegulatorySourceArtifact(checkerActor, { artifactId: art.id, reviewState: 'SIMULATION_REVIEWED', reviewerRole: 'COMPLIANCE_CHECKER', reviewNotes: 'Verified' });
  const clauseRevIds: string[] = [];
  for (const spec of STARTER_STATUTORY_CLAUSES) {
    const rev = await proposeClauseRevision(makerActor, {
      clauseCode: spec.clauseCode,
      legacyGroup: spec.legacyGroup,
      controlClass: spec.controlClass,
      executionMode: spec.executionMode,
      citation: spec.citation,
      title: spec.title,
      paraphrase: spec.paraphrase,
      sourceArtifactId: art.id,
      sourceCode: 'SRC-PH1-2014',
      sourcePage: '1',
      effectiveFrom: '2014-04-01',
      applicableCohorts: spec.applicableCohorts,
      commands: spec.commands,
      handlerKey: spec.handlerKey,
      handlerVersion: spec.handlerVersion,
      parameters: spec.parameters,
      evidenceContract: spec.evidenceContract,
    });
    await reviewClauseRevision(checkerActor, { clauseRevisionId: rev.id, reviewStatus: 'SIMULATION_REVIEWED' });
    clauseRevIds.push(rev.id);
  }
  await publishRegulatoryBundle(checkerActor, { bundleCode: 'BUNDLE-PH1-E2E', title: 'Phase1 Bundle', legalRegime: 'NIDHI_RULES_2014', effectiveFrom: '2014-04-01', clauseRevisionIds: clauseRevIds, publishMode: 'PUBLISHED_SANDBOX' });

  const evApp = await seedEvidence(makerActor, 'ph1-app', 'v1');
  const appSub = await saveOrSubmitApplicabilityRevision(makerActor, {
    submit: true,
    legalIdentityRevId: appr2.id,
    legalName: 'Navodaya Phase1 Nidhi Ltd',
    incorporationDate: '2017-06-15',
    declarationStatus: 'DECLARED',
    gazetteReference: 'G.S.R. 258(E)',
    gazetteDate: '2018-04-01',
    ndh4FilingRef: 'SRN-NDH4-2018-001',
    ndh4FiledAt: '2018-03-01',
    commencementFilingRef: 'NDH-1-2018',
    commencementStatus: 'YES',
    fitAndProperStatus: 'YES',
    threeProfitYearsStatus: 'YES',
    operatingStatus: 'SANDBOX_ACTIVE',
    registeredState: 'Tamil Nadu',
    registeredDistrict: 'Chennai',
    externalDepositRateCapPct: '12.50',
    externalRateSourceRef: 'RBI-NBFC-RATE-2026',
    externalRateEffectiveFrom: '2026-01-01',
    externalRateEffectiveTo: '2027-03-31',
    highestOfferedDepositRatePct: '8.50',
    savingsBenchmarkRatePct: '3.50',
    auditedPaidUpCapital: '1200000.00',
    auditedFreeReserves: '1000000.00',
    accumulatedLosses: '100000.00',
    intangibleAssets: '100000.00',
    auditedDepositTotal: '5000000.00',
    auditedStatementDate: '2026-03-31',
    evidenceArtifactIds: [evApp.id],
    effectiveFrom: '2026-04-01',
    effectiveTo: '2027-03-31',
  });
  assert.equal(appSub.cohort, 'COHORT_2014_2019');
  await reviewApplicabilityRevision(checkerActor, {
    profileId: appSub.id,
    expectedRevision: appSub.revision,
    action: 'APPROVE',
    notes: 'Applicability & cohort verified against Gazette & NDH-4.',
  });

  // ── 3 & 4. Section 03 (NOF + Server Calculation + Tamper Reject) + Section 04 (Missing Calendar -> Shortfall Block -> Compliant Pass) ──
  const evCa = await seedEvidence(makerActor, 'ph1-ca', 'v1');
  // Tamper check: clientComputedNof !== server computed 20,00,000.00
  await assert.rejects(
    () =>
      saveOrSubmitFinancialReserveRevision(makerActor, {
        submit: false,
        asOfDate: businessDate,
        effectiveFrom: '2026-04-01',
        effectiveTo: '2027-03-31',
        auditedHistoryStatus: 'AUDITED_AVAILABLE',
        paidUpEquityShareCapital: '1200000.00',
        auditedFreeReserves: '1000000.00',
        accumulatedLosses: '100000.00',
        intangibleAssets: '100000.00',
        excludedCapital: '0.00',
        clientComputedNof: '9999999.00',
        auditedDepositTotal: '5000000.00',
        npaStatus: 'KNOWN',
        npaGrossAmount: '0.00',
        npaProvisionHeld: '0.00',
        sourceDocumentRef: 'CA-UDIN-2026-001',
        caReviewerId: 'CA-MNO-4455',
        evidenceArtifactId: evCa.id,
        reserveInvestments: [],
      }),
    /NIDHI_NOF_CALCULATION_MISMATCH/,
  );

  // Without approved working-day calendar, Readiness Section 04 stays UNRESOLVED
  const ovNoCal = await getPhase1SetupOverview(makerActor, businessDate);
  assert.equal(ovNoCal.calendarResolution.status, 'UNRESOLVED');
  assert.equal(ovNoCal.calendarResolution.reasonCode, 'MISSING_APPROVED_CALENDAR');

  // Propose & Approve working-day calendar for second preceding month (2026-10 -> 2026-10-30)
  const calProp = await proposeWorkingDayCalendar(makerActor, {
    yearMonth: secPrevMonth,
    lastWorkingDay,
    workingDays: ['2026-10-28', '2026-10-29', lastWorkingDay],
    rationale: 'Tamil Nadu Negotiable Instruments & RBI Clearing Calendar Oct 2026',
    effectiveFrom: `${secPrevMonth}-01`,
  });
  await reviewWorkingDayCalendar(checkerActor, { calendarId: calProp.id, action: 'APPROVE', notes: 'Working day verified.' });

  // Multi-branch company-wide deposit reconciliation on lastWorkingDay: HO 30L + MDU 20L = 50,00,000.00 (10% Rule 14 req = 5,00,000.00)
  const ovWithCal = await getPhase1SetupOverview(makerActor, businessDate);
  assert.equal(ovWithCal.calendarResolution.status, 'RESOLVED');
  assert.equal(ovWithCal.calendarResolution.referenceDateIso, lastWorkingDay);
  assert.equal(ovWithCal.reconciliation.referenceCompanyDeposits?.totalDepositsFormatted, '5000000.00');
  assert.equal(ovWithCal.reconciliation.referenceCompanyDeposits?.branchBreakdown.length, 2);

  // Shortfall scenario (P1-04-AC08B): ₹3,00,000 eligible unencumbered FD + ₹4,00,000 PLEDGED (excluded!) -> 2,00,000 shortfall
  const evFdr1 = await seedEvidence(makerActor, 'ph1-fdr-1', 'v1');
  const evFdrPledged = await seedEvidence(makerActor, 'ph1-fdr-pledged', 'v1');
  const statShort = await saveOrSubmitFinancialReserveRevision(makerActor, {
    submit: true,
    asOfDate: businessDate,
    effectiveFrom: '2026-04-01',
    effectiveTo: '2027-03-31',
    statementPeriodFrom: '2025-04-01',
    statementPeriodTo: '2026-03-31',
    auditedHistoryStatus: 'AUDITED_AVAILABLE',
    paidUpEquityShareCapital: '1200000.00',
    auditedFreeReserves: '1000000.00',
    accumulatedLosses: '100000.00',
    intangibleAssets: '100000.00',
    excludedCapital: '0.00',
    auditedDepositTotal: '5000000.00',
    npaStatus: 'KNOWN',
    npaGrossAmount: '0.00',
    npaProvisionHeld: '0.00',
    sourceDocumentRef: 'CA-UDIN-2026-001',
    caReviewerId: 'CA-MNO-4455',
    csReviewerId: 'CS-7788',
    evidenceArtifactId: evCa.id,
    professionalReviewStatus: 'CA_PROFESSIONALLY_SIGNED',
    approvedReserveReferenceDate: lastWorkingDay,
    reserveInvestments: [
      {
        institutionName: 'State Bank of India',
        instrumentType: 'FD_SCHEDULED_BANK',
        instrumentRef: 'SBI-FDR-300K',
        ownerEntityName: 'Navodaya Phase1 Nidhi Ltd',
        principalAmount: '300000.00',
        valuationDate: lastWorkingDay,
        maturityDate: '2027-10-30',
        encumbranceStatus: 'UNENCUMBERED',
        evidenceArtifactId: evFdr1.id,
      },
      {
        institutionName: 'Indian Bank',
        instrumentType: 'FD_SCHEDULED_BANK',
        instrumentRef: 'IB-PLEDGED-400K',
        ownerEntityName: 'Navodaya Phase1 Nidhi Ltd',
        principalAmount: '400000.00',
        valuationDate: lastWorkingDay,
        maturityDate: '2027-10-30',
        encumbranceStatus: 'PLEDGED',
        evidenceArtifactId: evFdrPledged.id,
      },
    ],
  });
  await reviewFinancialReserveRevision(checkerActor, {
    statutoryInputId: statShort.id,
    action: 'APPROVE',
    notes: 'Factual financial & shortfall snapshot approved.',
  });

  const ovShort = await getPhase1SetupOverview(checkerActor, businessDate);
  assert.equal(ovShort.reserveEvaluation.outcome, 'SHORTFALL');
  assert.equal(ovShort.reserveEvaluation.eligibleReserveFormatted, '300000.00');
  assert.equal(ovShort.reserveEvaluation.requiredReserveFormatted, '500000.00');
  assert.equal(ovShort.reserveEvaluation.shortfallFormatted, '200000.00');
  const rCardShort = ovShort.readiness.cards.find((c) => c.section === '04_RULE14_RESERVE');
  assert.equal(rCardShort?.approvalStatus, 'APPROVED');
  assert.equal(rCardShort?.evaluationStatus, 'FAIL');
  assert.equal(ovShort.readiness.overallReadiness, 'HELD');

  // Also seed Rule 14 clause in STARTER_STATUTORY_CLAUSES inside published bundle so acceptDeposit blocks shortfall
  const quoteNew = await quoteNidhiDeposit(makerActor, 'fd12', {
    openedOn: businessDate,
    amount: '10000.00',
    tenureMonths: 12,
  });
  const shortCompliance = await evaluateStatutoryCompliance(makerActor, {
    command: 'acceptDeposit',
    subjectRef: 'rk-short-test',
    stage: 'EXECUTE',
    targetPayload: {
      valueDate: businessDate,
      depositKind: 'FD',
      tenureMonths: 12,
      annualRatePct: '8.50',
      amount: '10000.00',
      memberProfileId: mem1.id,
    },
  });
  assert.equal(shortCompliance.overallDisposition, 'FAIL');
  assert.ok(shortCompliance.clauseResults.some((c) => c.clauseCode === 'WP29-CLAUSE-D-11' && c.status === 'FAIL'));

  // Add second unencumbered FD ₹3,00,000 -> total eligible ₹6,00,000 (>= ₹5,00,000 -> ₹1,00,000 surplus) & Approve
  const evFdr2 = await seedEvidence(makerActor, 'ph1-fdr-2', 'v1');
  const statPass = await saveOrSubmitFinancialReserveRevision(makerActor, {
    submit: true,
    asOfDate: businessDate,
    effectiveFrom: '2026-04-01',
    effectiveTo: '2027-03-31',
    statementPeriodFrom: '2025-04-01',
    statementPeriodTo: '2026-03-31',
    auditedHistoryStatus: 'AUDITED_AVAILABLE',
    paidUpEquityShareCapital: '1200000.00',
    auditedFreeReserves: '1000000.00',
    accumulatedLosses: '100000.00',
    intangibleAssets: '100000.00',
    excludedCapital: '0.00',
    auditedDepositTotal: '5000000.00',
    npaStatus: 'KNOWN',
    npaGrossAmount: '0.00',
    npaProvisionHeld: '0.00',
    sourceDocumentRef: 'CA-UDIN-2026-002',
    caReviewerId: 'CA-MNO-4455',
    csReviewerId: 'CS-7788',
    evidenceArtifactId: evCa.id,
    professionalReviewStatus: 'CA_PROFESSIONALLY_SIGNED',
    approvedReserveReferenceDate: lastWorkingDay,
    reserveInvestments: [
      {
        institutionName: 'State Bank of India',
        instrumentType: 'FD_SCHEDULED_BANK',
        instrumentRef: 'SBI-FDR-300K',
        ownerEntityName: 'Navodaya Phase1 Nidhi Ltd',
        principalAmount: '300000.00',
        valuationDate: lastWorkingDay,
        maturityDate: '2027-10-30',
        encumbranceStatus: 'UNENCUMBERED',
        evidenceArtifactId: evFdr1.id,
      },
      {
        institutionName: 'Canara Bank',
        instrumentType: 'FD_SCHEDULED_BANK',
        instrumentRef: 'CNR-FDR-300K',
        ownerEntityName: 'Navodaya Phase1 Nidhi Ltd',
        principalAmount: '300000.00',
        valuationDate: lastWorkingDay,
        maturityDate: '2027-10-30',
        encumbranceStatus: 'UNENCUMBERED',
        evidenceArtifactId: evFdr2.id,
      },
    ],
  });
  await reviewFinancialReserveRevision(checkerActor, {
    statutoryInputId: statPass.id,
    action: 'APPROVE',
    notes: 'Additional ₹3,00,000 unencumbered FDR verified — surplus confirmed.',
  });

  // Final Readiness check: 4/4 PASS & READY_FOR_NEXT_PHASE & Production still FALSE!
  const finalOverview = await getPhase1SetupOverview(checkerActor, businessDate);
  assert.equal(finalOverview.reserveEvaluation.outcome, 'COMPLIANT');
  assert.equal(finalOverview.reserveEvaluation.eligibleReserveFormatted, '600000.00');
  assert.equal(finalOverview.reserveEvaluation.surplusFormatted, '100000.00');
  assert.equal(finalOverview.readiness.passedSections, 4);
  assert.equal(finalOverview.readiness.overallReadiness, 'READY_FOR_NEXT_PHASE');
  assert.equal(finalOverview.readiness.productionFinancialExecution, false);
  assert.equal(finalOverview.readiness.productionAuthorizationStatus, 'NOT_AUTHORIZED');

  // Re-evaluate Rule 14 on acceptDeposit after surplus -> Rule 14 clause is PASS (not FAIL)
  const postCompliance = await evaluateStatutoryCompliance(makerActor, {
    command: 'acceptDeposit',
    subjectRef: 'rk-post-surplus',
    stage: 'EXECUTE',
    targetPayload: {
      valueDate: businessDate,
      depositKind: 'FD',
      tenureMonths: 12,
      annualRatePct: '8.50',
      amount: '10000.00',
      memberProfileId: mem1.id,
    },
  });
  assert.equal(postCompliance.clauseResults.find((c) => c.clauseCode === 'WP29-CLAUSE-D-11')?.status, 'PASS');

  // Operating status ACTIVE_SANDBOX_SIM now succeeds with all prerequisites met, and RESTRICTED_SERVICING_ONLY blocks new origination (P1-02-US08)
  const opActive = await proposeOperatingStatusChange(makerActor, {
    nextStatus: 'ACTIVE_SANDBOX_SIM',
    effectiveDate: businessDate,
    evidenceHash: sha('op-active-sim'),
    reason: 'All Phase 1 statutory gates passed in sandbox.',
  });
  await approveOperatingStatusChange(checkerActor, opActive.approvalId);

  const opRestrict = await proposeOperatingStatusChange(makerActor, {
    nextStatus: 'RESTRICTED_SERVICING_ONLY',
    effectiveDate: businessDate,
    evidenceHash: sha('restrict'),
    reason: 'Hold new business test',
  });
  await approveOperatingStatusChange(checkerActor, opRestrict.approvalId);
  await assert.rejects(
    () =>
      applyNidhiDepositAccount(makerActor, {
        requestKey: 'rk-restricted-block',
        memberId: mem1.id,
        productCode: 'fd12',
        openedOn: businessDate,
        amount: '10000.00',
        tenureMonths: 12,
        quoteHash: quoteNew.quoteHash,
        evidenceHash: sha('ev-rk-block'),
      }),
    /NIDHI_COMPANY_SUSPENDED_NO_NEW_BUSINESS/,
  );

  // Verify existing member/nominee/15-shares/certificate/ledger preservation (P1-X-US04)
  const [mCount, nomCount, allotAgg, jeCount] = await Promise.all([
    prisma.nidhiMemberProfile.count({ where: { tenantId } }),
    prisma.nidhiMemberNominee.count({ where: { tenantId } }),
    prisma.nidhiShareAllotment.aggregate({ where: { tenantId, appType, memberProfileId: mem1.id }, _sum: { shareCount: true }, _count: true }),
    prisma.journalEntry.count({ where: { tenantId, id: { in: seededJournalIds } } }),
  ]);
  assert.equal(mCount, 2);
  assert.equal(nomCount, 2);
  assert.equal(allotAgg._count, 1);
  assert.equal(allotAgg._sum.shareCount, 15);
  assert.equal(jeCount, seededJournalIds.length);
});
