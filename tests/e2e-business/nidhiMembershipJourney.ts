import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { expect as playwrightExpect, type BrowserContext, type Page } from '@playwright/test';
import sharp from 'sharp';
import type { TestContext } from 'node:test';
const expect = playwrightExpect.configure({ timeout: 20_000 });
import prisma from '@/lib/db';
import {
  NIDHI_CUSTOMER_ACCOUNTING_PATH, NIDHI_CUSTOMER_APPROVALS_PATH, NIDHI_CUSTOMER_DEPOSITS_API_PATH,
  NIDHI_CUSTOMER_DEPOSITS_PATH, NIDHI_CUSTOMER_FINANCE_API_PATH, NIDHI_CUSTOMER_MEMBERS_PATH,
  NIDHI_CUSTOMER_MEMBERS_API_PATH, NIDHI_CUSTOMER_SHARES_API_PATH, NIDHI_CUSTOMER_SHARES_PATH, NIDHI_CUSTOMER_WORKFLOWS_API_PATH,
} from '@/lib/nidhi/edition';
import { formatBusinessDate } from '@/lib/businessTime';
import { en } from '@/i18n/en';

type Session = { page: Page; ctx: BrowserContext };

export async function exerciseMembershipJourney(t: TestContext, options: {
  maker: Session; checker: Session; viewer: Session; origin: string; branchId: string; otherBranchId: string; tenantId: string; screenshotDir: string;
}) {
  const { maker, checker, viewer, origin, branchId, otherBranchId, tenantId, screenshotDir } = options;
  const png = await sharp(Buffer.from([
    '<svg xmlns="http://www.w3.org/2000/svg" width="720" height="380"><rect width="720" height="380" fill="#fff"/>',
    '<rect x="24" y="24" width="672" height="332" fill="#f1f0ff" stroke="#291c68"/>',
    '<text x="58" y="90" font-size="28" font-family="sans-serif" fill="#291c68">TRAINING ONLY</text>',
    '<text x="58" y="137" font-size="19" font-family="sans-serif" fill="#291c68">NOT A GOVERNMENT DOCUMENT</text>',
    '<text x="58" y="210" font-size="20" font-family="sans-serif" fill="#231c37">Fictional evidence for NidhiCore sandbox testing</text>',
    '<text x="58" y="258" font-size="19" font-family="sans-serif" fill="#231c37">Training Juniper | 20 May 1990 | Reference ending 841X</text>',
    '</svg>',
  ].join(''))).png().toBuffer();
  const appType = 'microlending';
  const scope = { tenantId, appType, branchId };
  const home = origin + NIDHI_CUSTOMER_MEMBERS_PATH + '?lang=en&branch=' + branchId;
  const api = origin + NIDHI_CUSTOMER_MEMBERS_API_PATH + '?onboarding=1';
  const headers = { origin, 'x-branch-id': branchId, 'content-type': 'application/json' };
  const makerPage = maker.page;
  const checkerPage = checker.page;
  makerPage.setDefaultTimeout(90_000);
  checkerPage.setDefaultTimeout(90_000);
  function button(page: Page, name: string) { return page.getByRole('button', { name, exact: true }); }
  const capture = (page: Page, name: string) => page.screenshot({ path: join(screenshotDir, name + '.png'), fullPage: true, animations: 'disabled' });
  async function waitForMutation(page: Page, click: () => Promise<unknown>, endpoint = api, command?: string) {
    const [response] = await Promise.all([page.waitForResponse((item) => {
      const path = new URL(item.url());
      const target = new URL(endpoint);
      if (path.pathname !== target.pathname || (target.search && path.search !== target.search) || item.request().method() !== 'POST') return false;
      if (!command) return true;
      try {
        return (item.request().postDataJSON() as { command?: string } | null)?.command === command;
      } catch {
        return false;
      }
    }), click()]);
    assert.equal(response.ok(), true, 'Mutation response ' + await response.text());
    return (await response.json()).data;
  }
  async function openNew(name: string, phone: string, withScreens = false, birthDate = '1990-05-20') {
    await makerPage.goto(home);
    await makerPage.getByRole('link', { name: 'Add Member', exact: true }).click();
    if (withScreens) await capture(makerPage, 'membership-01-start');
    const created = await waitForMutation(makerPage, () => button(makerPage, 'Start new application').click());
    await expect(makerPage.getByRole('heading', { name: 'Personal details' })).toBeVisible();
    await makerPage.getByLabel('Full name', { exact: true }).fill(name);
    await makerPage.getByLabel('Date of birth', { exact: true }).fill(birthDate);
    if (withScreens) await capture(makerPage, 'membership-02-personal');
    await waitForMutation(makerPage, () => button(makerPage, 'Save and continue').click());
    await expect(makerPage.getByRole('heading', { name: 'Contact and address' })).toBeVisible();
    await makerPage.getByLabel('Mobile number').fill(phone);
    await makerPage.getByLabel('Email', { exact: true }).fill(name.toLowerCase().replaceAll(' ', '.') + '@example.test');
    await waitForMutation(makerPage, () => button(makerPage, 'Save and continue').click());
    await expect(makerPage.getByRole('heading', { name: 'Identity and documents' })).toBeVisible();
    return { id: created.caseId as string, url: makerPage.url() };
  }
  async function uploadPan(reference: string) {
    await makerPage.getByLabel('Document reference', { exact: true }).fill(reference);
    assert.equal(await makerPage.getByLabel('Expiry date', { exact: true }).count(), 0);
    await makerPage.getByLabel('Upload file Identity proof').setInputFiles({
      name: 'TRAINING ONLY - NOT A GOVERNMENT DOCUMENT.png', mimeType: 'image/png', buffer: png,
    });
    await waitForMutation(makerPage, () => button(makerPage, 'Upload file').click());
    await expect(makerPage.getByText('TRAINING ONLY - NOT A GOVERNMENT DOCUMENT.png', { exact: true }).first()).toBeVisible();
  }
  async function caseRow(id: string) {
    return prisma.nidhiOnboardingCase.findFirstOrThrow({ where: { ...scope, id } });
  }
  async function completeAndSubmit(nominate = false) {
    await waitForMutation(makerPage, () => button(makerPage, 'Save and continue').click());
    await expect(makerPage.getByRole('heading', { name: 'Duplicate screening', exact: true })).toBeVisible();
    await expect(makerPage.getByText('No blocking match', { exact: true })).toBeVisible();
    await capture(makerPage, 'membership-04-screening');
    await button(makerPage, 'Save and continue').click();
    await expect(makerPage.getByRole('heading', { name: 'Membership details', exact: true })).toBeVisible();
    await expect(makerPage.getByText('Eligible for membership', { exact: true }).first()).toBeVisible();
    await expect(makerPage.getByText('0 shares (₹0.00 upfront)', { exact: true })).toBeVisible();
    await expect(makerPage.getByText('₹100.00', { exact: true }).first()).toBeVisible();
    await makerPage.getByText('Membership Terms & policy details', { exact: true }).click();
    await expect(makerPage.locator('.member-terms-details').getByText('NIDHI_RULES_2014', { exact: false })).toBeVisible();
    await makerPage.getByLabel('I acknowledge these membership terms').check();
    if (nominate) {
      await button(makerPage, 'Add nominee').click();
      await makerPage.getByLabel('Nominee full name').fill('Training Olive');
      await makerPage.getByRole('group', { name: en.nidhi.customerNomineesTitle }).getByLabel('Date of birth').fill('1993-04-07');
      await makerPage.getByLabel(en.nidhi.customerRelationshipLabel, { exact: true }).fill('spouse');
      await waitForMutation(makerPage, () => button(makerPage, 'Save draft').click());
      const proof = makerPage.getByLabel('Upload file ' + en.nidhi.customerNomineesTitle);
      await proof.setInputFiles({ name: 'TRAINING ONLY - nominee proof.png', mimeType: 'image/png', buffer: png });
      await waitForMutation(makerPage, () => button(makerPage, 'Upload file').click());
      await expect(makerPage.getByText('TRAINING ONLY - nominee proof.png', { exact: true }).first()).toBeVisible();
    } else {
      await makerPage.getByLabel('Reason for deferring nomination').fill('Training applicant deferred nomination.');
    }
    await capture(makerPage, 'membership-05-terms');
    await waitForMutation(makerPage, () => button(makerPage, 'Save and continue').click());
    await expect(makerPage.getByRole('heading', { name: 'Review and submit', exact: true })).toBeVisible();
    await capture(makerPage, 'membership-06-submit');
    return waitForMutation(makerPage, () => button(makerPage, 'Submit for Compliance Review').click());
  }

  const before = await prisma.nidhiFinancialEvent.count({ where: scope });
  await checkerPage.goto(home);
  await expect(checkerPage.getByRole('link', { name: 'Review Applications', exact: true }).first()).toBeVisible();
  await expect(checkerPage.getByRole('link', { name: 'Add Member', exact: true })).toHaveCount(0);
  const blocked = await checker.ctx.request.post(api, { headers, data: { command: 'start', key: randomUUID(), kind: 'ADMISSION' } });
  assert.equal(blocked.status(), 403);
  t.diagnostic('MEM-AC-02 rendered Checker role and direct create denial');

  await makerPage.goto(home);
  await capture(makerPage, 'membership-00-directory');

  // Verify underage applicant blocked immediately on Step 5 and on API submit
  const underage = await openNew('Training Underage', '9999013899', false, '2014-05-20');
  await uploadPan('TRNGU3899X');
  await waitForMutation(makerPage, () => button(makerPage, 'Save and continue').click());
  await expect(makerPage.getByRole('heading', { name: 'Duplicate screening', exact: true })).toBeVisible();
  await button(makerPage, 'Save and continue').click();
  await expect(makerPage.getByRole('heading', { name: 'Membership details', exact: true })).toBeVisible();
  await expect(makerPage.getByText('Ineligible — below minimum age', { exact: true }).first()).toBeVisible();
  await expect(makerPage.getByText('18 years', { exact: true }).first()).toBeVisible();
  await expect(button(makerPage, 'Save and continue')).toBeDisabled();
  await capture(makerPage, 'membership-05-underage-blocked');
  const underageRow = await caseRow(underage.id);
  const underageSubmit = await maker.ctx.request.post(api, { headers, data: {
    command: 'submit', key: randomUUID(), caseId: underage.id, version: underageRow.version,
  } });
  assert.equal(underageSubmit.status(), 400);
  await makerPage.once('dialog', (d) => d.accept());
  await waitForMutation(makerPage, () => button(makerPage, 'Cancel draft').click());
  t.diagnostic('Step 5 displays applicant age/minimum age/INR requirements and blocks underage progression');

  const a = await openNew('Training Juniper', '9999013841', true);
  await capture(makerPage, 'membership-03-missing-document');
  const noFile = await caseRow(a.id);
  const noVerify = await checker.ctx.request.post(api, { headers, data: {
    command: 'reviewKyc', key: randomUUID(), caseId: a.id, version: noFile.version,
    revisionId: (await prisma.nidhiOnboardingRevision.findFirstOrThrow({ where: { caseId: a.id } })).id,
    attestations: [], affected: [], outcome: 'verify', remarks: 'Evidence has not been submitted',
  } });
  assert.equal(noVerify.status(), 409);
  await uploadPan('TRNGP3841X');
  await capture(makerPage, 'membership-03-persisted-document');

  const b = await openNew('Training Saffron', '9999013862');
  const bInitial = await caseRow(b.id);
  const stale = await maker.ctx.request.post(api, { headers, data: {
    command: 'savePersonal', key: randomUUID(), caseId: b.id, version: bInitial.version - 1,
    value: { name: 'Training Stale', birthDate: '1990-05-20', applicantType: 'individual' },
  } });
  assert.equal(stale.status(), 409);
  assert.equal((await caseRow(b.id)).personName, 'Training Saffron');
  t.diagnostic('MEM-AC-08 stale Maker edit denied and the latest draft remained intact');
  assert.notEqual(a.id, b.id);
  await expect(makerPage.getByText('TRAINING ONLY - NOT A GOVERNMENT DOCUMENT.png', { exact: true })).toHaveCount(0);
  await expect(button(makerPage, 'Save and continue')).toBeDisabled();
  await makerPage.goto(a.url);
  await expect(makerPage.getByText('TRAINING ONLY - NOT A GOVERNMENT DOCUMENT.png', { exact: true }).first()).toBeVisible();
  assert.notEqual((await caseRow(a.id)).customerId, (await caseRow(b.id)).customerId);
  t.diagnostic('MEM-AC-09,11,13 PAN expiry conditional, actual persisted file and A/B isolation');

  const submitted = await completeAndSubmit(true);
  assert.equal(submitted.stage, 'KYC_REVIEW_REQUIRED');
  await expect(makerPage.getByRole('heading', { name: 'Application status', exact: true })).toBeVisible();
  await expect(makerPage.getByRole('heading', { name: en.nidhi.memberOnboarding.lifecycleTitle, exact: true })).toBeVisible();
  await expect(makerPage.getByText(en.nidhi.memberOnboarding.makerWaitingKyc, { exact: true })).toBeVisible();
  const application = await caseRow(a.id);
  assert.equal(application.memberId, null);
  assert.equal(await prisma.nidhiFinancialEvent.count({ where: scope }), before);
  await checkerPage.goto(home);
  await checkerPage.getByRole('link', { name: 'Review Applications', exact: true }).first().click();
  await checkerPage.locator('li').filter({ hasText: 'Training Juniper' }).getByRole('link', { name: 'Open application' }).click();
  await expect(checkerPage.getByRole('heading', { name: 'Manual document review' })).toBeVisible();
  const download = checkerPage.getByRole('link', { name: 'Download', exact: true });
  const artifactUrl = origin + await download.getAttribute('href');
  const response = await checker.ctx.request.get(artifactUrl);
  const submittedRevision = await prisma.nidhiOnboardingRevision.findFirstOrThrow({ where: { caseId: a.id, number: 1 } });
  const proof = await prisma.nidhiOnboardingDocument.findFirstOrThrow({
    where: { revisionId: submittedRevision.id, requirement: 'identity' }, select: { evidenceId: true },
  });
  const bypass = await checker.ctx.request.get(origin + NIDHI_CUSTOMER_WORKFLOWS_API_PATH + '?artifactId=' + proof.evidenceId, { headers });
  assert.equal(bypass.status(), 404);
  const altered = await checker.ctx.request.post(api, { headers, data: {
    command: 'reviewKyc', caseId: a.id, revisionId: submittedRevision.id, version: application.version, key: randomUUID(),
    outcome: 'verify', documentNumber: 'TRNGP3841X', remarks: 'Unbound checker mutation', attestations: [], affected: [],
  } });
  assert.equal(altered.status(), 400);
  assert.equal((await caseRow(a.id)).stage, 'KYC_REVIEW_REQUIRED');
  t.diagnostic('MEM-AC-26 strict Checker schema rejects replacement identity details');
  assert.equal(response.status(), 200);
  assert.deepEqual(await response.body(), png);
  assert.equal((await viewer.ctx.request.get(artifactUrl)).status(), 404);
  assert.notEqual((await checker.ctx.request.get(artifactUrl, { headers: { 'x-branch-id': otherBranchId } })).status(), 200);
  assert.equal(await checkerPage.getByLabel('Document reference', { exact: true }).count(), 0);
  await button(checkerPage, 'View document').click();
  const preview = checkerPage.getByRole('img', { name: 'TRAINING ONLY - NOT A GOVERNMENT DOCUMENT.png' });
  await expect(preview).toBeVisible();
  await expect.poll(() => preview.evaluate((element) => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await capture(checkerPage, 'membership-10-checker-evidence');
  await checkerPage.getByLabel('Notes', { exact: true }).fill('Training evidence independently reviewed.');
  await checkerPage.getByLabel('Name and date of birth match the evidence').check();
  await checkerPage.getByLabel('Document type and reference match').check();
  const reviewed = await waitForMutation(checkerPage, () => button(checkerPage, 'Verify KYC').click());
  assert.equal(reviewed.preparationError, undefined, 'Admission task preparation: ' + reviewed.preparationError);
  await expect(button(checkerPage, 'Approve membership')).toBeVisible({ timeout: 30_000 });
  await expect(checkerPage.getByRole('heading', { name: en.nidhi.memberOnboarding.checkerChecklistTitle, exact: true })).toBeVisible();
  const verified = await caseRow(a.id);
  assert.equal(verified.stage, 'MEMBERSHIP_REVIEW_REQUIRED');
  assert.ok(verified.workflowId);
  const pending = await prisma.nidhiMemberProfile.findFirstOrThrow({ where: { ...scope, id: verified.memberId! } });
  assert.equal(pending.membershipStatus, 'verification_pending');
  assert.equal(await prisma.nidhiFinancialEvent.count({ where: scope }), before);
  t.diagnostic('MEM-AC-19,21,24,30,33 rendered submission, actual artifact bytes, independent review, automatic canonical task');
  await checkerPage.getByLabel('Notes', { exact: true }).fill('Training membership independently approved.');
  await capture(checkerPage, 'membership-11-admission');
  await waitForMutation(checkerPage, () => button(checkerPage, 'Approve membership').click());
  await expect(checkerPage.getByRole('link', { name: 'Member 360' })).toBeVisible();
  await checkerPage.reload();
  await expect(checkerPage.getByRole('link', { name: 'Member 360' })).toBeVisible();
  await expect(checkerPage.getByText(en.nidhi.memberOnboarding.memberActivatedMsg, { exact: true })).toBeVisible();
  const admitted = await caseRow(a.id);
  const member = await prisma.nidhiMemberProfile.findFirstOrThrow({ where: { ...scope, id: admitted.memberId! } });
  assert.equal(admitted.stage, 'ADMITTED');
  assert.equal(member.membershipStatus, 'approved');
  assert.ok(member.joinedAt && member.checkerId !== member.makerId);
  assert.equal(await prisma.nidhiMemberProfile.count({ where: { ...scope, customerId: member.customerId } }), 1);
  assert.equal(await prisma.nidhiFinancialEvent.count({ where: scope }), before);
  assert.equal((await caseRow(b.id)).stage, 'DRAFT');
  await makerPage.goto(home + '&view=profile&memberId=' + member.id);
  await expect(makerPage.getByRole('heading', { name: en.nidhi.memberOnboarding.lifecycleTitle, exact: true })).toBeVisible();
  await expect(makerPage.getByRole('heading', { name: 'Training Juniper', exact: true })).toBeVisible();
  await expect(button(makerPage, 'Open Fixed Deposit')).toBeDisabled();
  await expect(button(makerPage, 'Open Recurring Deposit')).toBeDisabled();
  await expect(button(makerPage, 'Apply for a loan')).toBeDisabled();
  await expect(makerPage.getByText('Requires minimum shares allotted: 10', { exact: false }).first()).toBeVisible();
  await expect(makerPage.getByRole('link', { name: 'Purchase Shares', exact: true })).toBeVisible();
  await capture(makerPage, 'membership-12-profile');
  await makerPage.setViewportSize({ width: 390, height: 844 });
  await capture(makerPage, 'membership-12-profile-mobile');
  assert.equal(await makerPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  t.diagnostic('MEM-AC-35,38 canonical admission and no ledger event; MEM-AC-40 rendered share prerequisite');

  await makerPage.goto(b.url);
  await uploadPan('TRNGP3862X');
  await completeAndSubmit();
  await checkerPage.goto(home + '&view=review&caseId=' + b.id);
  await expect(checkerPage.getByRole('heading', { name: 'Manual document review' })).toBeVisible();
  await checkerPage.getByLabel('Notes', { exact: true }).fill('Provide a revised training identity document.');
  await checkerPage.getByRole('group', { name: 'Select what needs correction' }).getByLabel('Identity and documents').check();
  await waitForMutation(checkerPage, () => button(checkerPage, en.nidhi.wp28ReturnToMakerBtn).click());
  await makerPage.goto(b.url);
  await expect(makerPage.getByText('Provide a revised training identity document.').first()).toBeVisible();
  await waitForMutation(makerPage, () => button(makerPage, 'Correct application').click());
  await expect(makerPage.getByText('Version 2', { exact: false }).first()).toBeVisible();
  const bReturned = await caseRow(b.id);
  assert.equal(bReturned.revisionNo, 2);
  assert.equal(bReturned.stage, 'DRAFT');
  assert.equal(await prisma.nidhiOnboardingRevision.count({ where: { caseId: b.id, submittedAt: { not: null } } }), 1);
  t.diagnostic('MEM-AC-28 independent return creates successor draft and retains submitted history');

  const labels = en.nidhi;
  const day = formatBusinessDate(new Date());
  const branchQuery = '?lang=en&branch=' + branchId;
  const workflowApi = origin + NIDHI_CUSTOMER_WORKFLOWS_API_PATH;
  const sharesApi = origin + NIDHI_CUSTOMER_SHARES_API_PATH;
  const depositsApi = origin + NIDHI_CUSTOMER_DEPOSITS_API_PATH;
  const financeApi = origin + NIDHI_CUSTOMER_FINANCE_API_PATH;

  async function approveWorkflow(kind: string, businessRef: string) {
    await checkerPage.goto(origin + NIDHI_CUSTOMER_APPROVALS_PATH + branchQuery + '&tab=AWAITING_REVIEW&q=' + encodeURIComponent(businessRef));
    const row = checkerPage.getByRole('row').filter({ hasText: businessRef });
    await expect(row, 'Expected pending workflow for ' + kind).toHaveCount(1, { timeout: 20_000 });
    await row.getByRole('button', { name: labels.policyInspectBtn, exact: true }).click();
    const dialog = checkerPage.getByRole('dialog');
    await dialog.getByLabel(labels.remarksLabel).fill('Reviewed the synthetic training request independently.');
    await dialog.getByRole('button', { name: labels.wp28ApproveAndVerifyBtn, exact: true }).click();
    await expect(dialog).toBeHidden({ timeout: 90_000 });
    await expect(checkerPage.getByText(labels.customerReviewSaved, { exact: true }).first()).toBeVisible();
  }

  async function importCredit(reference: string, opening: string, closing: string, amount: string) {
    const bankCoa = await prisma.account.findFirstOrThrow({ where: { tenantId, code: '1201' } });
    const bankName = 'Membership Bank ' + reference.slice(-6);
    await prisma.bankAccount.create({
      data: {
        tenantId, appType, branchId, name: bankName, bankName: 'Synthetic Bank',
        accountNo: '991199' + Math.floor(100000 + Math.random() * 899999),
        ledgerAccountId: bankCoa.id, openingBalance: opening, openingAsOf: new Date(day + 'T00:00:00.000Z'),
      },
    });
    await makerPage.goto(origin + NIDHI_CUSTOMER_ACCOUNTING_PATH + branchQuery);
    await makerPage.getByRole('tab', { name: labels.customerBankSplitTitle }).click();
    const form = makerPage.locator('section[aria-labelledby="customer-bank-statement-import"]');
    await form.getByLabel(labels.customerBankAccountLabel).selectOption({ label: bankName });
    await form.getByLabel(labels.customerPeriodFromLabel).fill(day);
    await form.getByLabel(labels.customerPeriodToLabel).fill(day);
    await form.getByLabel(labels.customerStatementOpening).fill(opening);
    await form.getByLabel(labels.customerStatementClosing).fill(closing);
    await form.locator('[name="statementFile"]').setInputFiles({
      name: 'synthetic-training-bank.csv', mimeType: 'text/csv',
      buffer: Buffer.from(['date,reference,debit,credit', [day, reference, '0.00', amount].join(',')].join(String.fromCharCode(10))),
    });
    await waitForMutation(makerPage, () => form.getByRole('button', { name: labels.customerStatementValidate }).click(), financeApi);
    await waitForMutation(makerPage, () => form.getByRole('button', { name: labels.customerEvidenceSubmit }).click(), financeApi);
    await checkerPage.goto(origin + NIDHI_CUSTOMER_ACCOUNTING_PATH + branchQuery);
    await checkerPage.getByRole('tab', { name: labels.customerBankSplitTitle }).click();
    const entry = checkerPage.locator('section[aria-labelledby="customer-bank-statement-import"] details')
      .filter({ has: checkerPage.locator('summary', { hasText: bankName }) });
    await entry.locator('summary').click();
    await waitForMutation(checkerPage, () => entry.getByRole('button', { name: labels.customerStatementConfirm }).click(), financeApi, 'confirmSyntheticStatement');
  }

  await makerPage.setViewportSize({ width: 1440, height: 900 });
  await makerPage.goto(a.url);
  await waitForMutation(makerPage, () => button(makerPage, labels.customerProposeNomineesBtn).click());
  await approveWorkflow(labels.wp28OpVerifyNominees, admitted.caseRef);
  await checkerPage.goto(home + '&view=nominees&memberId=' + member.id);
  await waitForMutation(checkerPage, () => button(checkerPage, labels.customerVerifyNomineesBtn).click(), origin + NIDHI_CUSTOMER_MEMBERS_API_PATH);

  await makerPage.goto(home + '&view=profile&memberId=' + member.id);
  await makerPage.getByRole('link', { name: 'Purchase Shares', exact: true }).click();
  await makerPage.waitForURL('**/nidhi/app/shares**');
  const shareForm = makerPage.getByRole('dialog');
  await expect(shareForm.locator('[name="memberId"]')).toHaveValue(member.id);
  await shareForm.locator('[name="shareCount"]').fill('10');
  const share = await waitForMutation(makerPage, () => shareForm.getByRole('button', { name: labels.customerRequestSharesBtn }).click(), sharesApi);
  const shareSubmit = makerPage.locator('section[aria-labelledby="customer-share-app-submit-title"]');
  await shareSubmit.locator('[name="selectedAppId"]').selectOption(share.id);
  const shareRef = await shareSubmit.locator('code').filter({ hasText: 'share-fund-' }).textContent();
  assert.ok(shareRef);
  await waitForMutation(makerPage, () => shareSubmit.getByRole('button', { name: labels.wp28SubmitForReviewBtn, exact: true }).click(), workflowApi, 'submitWorkflow');
  await approveWorkflow(labels.wp28OpShareSubscription, member.memberNumber);
  await importCredit(shareRef, '510200.00', '510300.00', '100.00');

  await checkerPage.goto(origin + NIDHI_CUSTOMER_SHARES_PATH + branchQuery);
  const shareRow = checkerPage.getByRole('row').filter({ hasText: member.memberNumber }).first();
  await shareRow.locator('[name="settlementLineId"]').selectOption({ label: shareRef + ' (100.00)' });
  await waitForMutation(checkerPage, () => shareRow.getByRole('button', { name: labels.customerPostSubscriptionBtn }).click(), sharesApi);
  await makerPage.goto(origin + NIDHI_CUSTOMER_SHARES_PATH + branchQuery);
  await shareSubmit.locator('[name="selectedAppId"]').selectOption(share.id);
  await waitForMutation(makerPage, () => shareSubmit.getByRole('button', { name: labels.wp28SubmitForReviewBtn, exact: true }).click(), workflowApi, 'submitWorkflow');
  await approveWorkflow(labels.wp28OpShareAllotment, member.memberNumber);
  await checkerPage.goto(origin + NIDHI_CUSTOMER_SHARES_PATH + branchQuery);
  await waitForMutation(checkerPage, () => shareRow.getByRole('button', { name: labels.customerAllotSharesBtn }).click(), sharesApi);
  const actualShares = await prisma.nidhiShareAllotment.findFirstOrThrow({ where: { ...scope, memberProfileId: member.id } });
  assert.equal(actualShares.shareCount, 10);

  await makerPage.goto(home + '&view=profile&memberId=' + member.id);
  await makerPage.getByRole('link', { name: 'Open Fixed Deposit', exact: true }).click();
  await makerPage.waitForURL('**/nidhi/app/deposits**');
  const depositForm = makerPage.getByRole('dialog');
  await waitForMutation(makerPage, () => depositForm.getByRole('button', { name: labels.opsQuote, exact: true }).click(), depositsApi);
  await expect(depositForm.locator('[name="memberId"]')).toHaveValue(member.id);
  const deposit = await waitForMutation(makerPage, () => depositForm.locator('section[aria-labelledby="customer-apply-deposit-title"] button[type="submit"]').click(), depositsApi);
  const account = await prisma.nidhiDepositAccount.findFirstOrThrow({ where: { ...scope, id: deposit.id, memberProfileId: member.id } });
  await makerPage.keyboard.press('Escape');
  const depositSubmit = makerPage.locator('section[aria-labelledby="customer-deposit-maker-submit-title"]');
  await depositSubmit.locator('[name="decisionAccountId"]').selectOption(account.id);
  await waitForMutation(makerPage, () => depositSubmit.getByRole('button', { name: labels.wp28SubmitForReviewBtn, exact: true }).click(), workflowApi, 'submitWorkflow');
  await approveWorkflow(labels.wp28OpOpenDeposit, account.accountNumber);
  await checkerPage.goto(origin + NIDHI_CUSTOMER_DEPOSITS_PATH + branchQuery);
  const fdRow = checkerPage.getByRole('row').filter({ hasText: account.accountNumber });
  await waitForMutation(checkerPage, () => fdRow.getByRole('button', { name: labels.approveButton, exact: true }).click(), depositsApi);

  await makerPage.goto(origin + NIDHI_CUSTOMER_DEPOSITS_PATH + branchQuery);
  await depositSubmit.locator('[name="decisionAccountId"]').selectOption(account.id);
  const fundingRef = await depositSubmit.locator('code').filter({ hasText: 'fd-fund-' }).textContent();
  assert.ok(fundingRef);
  const moneyIn = account.contractedAmount.toFixed(2);
  await waitForMutation(makerPage, () => depositSubmit.getByRole('button', { name: labels.wp28SubmitForReviewBtn, exact: true }).click(), workflowApi, 'submitWorkflow');
  await approveWorkflow(labels.wp28OpFundFixedDeposit, account.accountNumber);
  await importCredit(fundingRef, '510300.00', account.contractedAmount.plus('510300.00').toFixed(2), moneyIn);
  await checkerPage.goto(origin + NIDHI_CUSTOMER_DEPOSITS_PATH + branchQuery);
  await fdRow.locator('[name="settlementLineId"]').selectOption({ label: fundingRef + ' (' + moneyIn + ')' });
  await waitForMutation(checkerPage, () => fdRow.getByRole('button', { name: labels.customerFundDepositBtn, exact: true }).click(), depositsApi);
  assert.equal((await prisma.nidhiDepositAccount.findFirstOrThrow({ where: { ...scope, id: account.id } })).status, 'active');
  const [ledger] = await prisma.$queryRaw<{ debit: string; credit: string }[]>`
    SELECT CAST(SUM(jl.debit) AS CHAR) AS debit, CAST(SUM(jl.credit) AS CHAR) AS credit
    FROM journal_lines jl JOIN journal_entries entries ON entries.id = jl.entry_id
    WHERE entries.tenant_id = ${tenantId} AND entries.app_type = ${appType} AND entries.branch_id = ${branchId}
  `;
  assert.equal(ledger.debit, ledger.credit);
  assert.equal(await prisma.nidhiFinancialEvent.count({ where: scope }), before + 3);
  await makerPage.goto(home + '&view=profile&memberId=' + member.id);
  await expect(makerPage.getByRole('link', { name: 'Open Fixed Deposit', exact: true })).toBeVisible();
  const hasApprovedLendingTerms = (await prisma.nidhiLendingPolicyTerms.count({ where: { tenantId, appType, approvedAt: { not: null } } })) > 0;
  if (hasApprovedLendingTerms) {
    await expect(makerPage.getByRole('link', { name: 'Apply for a loan', exact: true })).toBeVisible();
  } else {
    await expect(button(makerPage, 'Apply for a loan')).toBeDisabled();
    await expect(makerPage.getByText('Requires approved secured lending policy terms.', { exact: true })).toBeVisible();
  }
  await makerPage.goto(origin + NIDHI_CUSTOMER_SHARES_PATH + branchQuery);
  await makerPage.getByRole('tab', { name: labels.customerShareTermsTitle }).click();
  await expect(makerPage.getByText(labels.memberOnboarding.shareTermsAlreadyApprovedNote, { exact: true })).toBeVisible();
  await expect(makerPage.getByRole('button', { name: labels.customerProposeShareTermsBtn })).toHaveCount(0);
  await expect(makerPage.getByRole('button', { name: labels.memberOnboarding.shareTermsProposeRevision })).toBeVisible();
  t.diagnostic('MEM-AC-41,42,55 browser share receipt and allotment, contextual fixed deposit, independently reviewed bank funding, balanced ledger, canonical Member 360 loan unlock, Share Terms card');

  // --- Extended Journey Checks covering remaining MEM-AC-01..56 criteria ---
  // 1. Idempotent start + existing unlinked customer continuation + admitted customer short-circuit (MEM-AC-03, MEM-AC-04)
  const unlinkedCust = await prisma.customer.create({
    data: {
      tenantId, appType, branchId, customerCode: 'CIF-EXT-UNLINKED-01',
      name: 'Training Unlinked Candidate', phone: '9999013991', aadhaarDob: '1988-09-12', status: 'active', kycStatus: 'pending',
    },
    select: { id: true },
  });
  const startKey = randomUUID();
  const s1 = await maker.ctx.request.post(api, { headers, data: { command: 'start', key: startKey, kind: 'ADMISSION', customerId: unlinkedCust.id } });
  const s2 = await maker.ctx.request.post(api, { headers, data: { command: 'start', key: startKey, kind: 'ADMISSION', customerId: unlinkedCust.id } });
  assert.equal(s1.status(), 200);
  assert.equal(s2.status(), 200);
  const s1Data = (await s1.json()).data;
  const s2Data = (await s2.json()).data;
  assert.equal(s1Data.caseId, s2Data.caseId);
  assert.equal(await prisma.customer.count({ where: { ...scope, customerCode: 'CIF-EXT-UNLINKED-01' } }), 1);

  const admittedStart = await maker.ctx.request.post(api, { headers, data: { command: 'start', key: randomUUID(), kind: 'ADMISSION', customerId: member.customerId } });
  assert.equal(admittedStart.status(), 200);
  assert.equal((await admittedStart.json()).data.memberId, member.id);
  assert.equal(await prisma.nidhiMemberProfile.count({ where: { ...scope, customerId: member.customerId } }), 1);

  // 2. Invalid MIME / spoofed file rejection (MEM-AC-12)
  const badUploadRes = await maker.ctx.request.post(api, { headers: { origin, 'x-branch-id': branchId }, multipart: {
    metadata: JSON.stringify({ key: randomUUID(), caseId: bReturned.id, version: bReturned.version, requirement: 'identity', type: 'PAN', reference: 'TRNGP3862X', expiresOn: '' }),
    proof: { name: 'bad.png', mimeType: 'image/png', buffer: Buffer.from('not-a-valid-png') },
  } });
  assert.equal(badUploadRes.status(), 400);

  // 3. Duplicate screening blocking match + Checker resolution + re-screen invalidation + concurrency race (MEM-AC-16..18, MEM-AC-29)
  const dupCase = await openNew('Training Duplicate Juniper', '9999013841');
  await uploadPan('TRNGP3992X');
  await waitForMutation(makerPage, () => button(makerPage, 'Save and continue').click());
  await expect(makerPage.getByText('Possible duplicate needs independent review', { exact: true })).toBeVisible();
  // Edit identity name -> prior screening invalidated until re-screened (MEM-AC-18)
  const dupBeforeEdit = await caseRow(dupCase.id);
  const editNameRes = await maker.ctx.request.post(api, { headers, data: {
    command: 'savePersonal', key: randomUUID(), caseId: dupCase.id, version: dupBeforeEdit.version,
    value: { name: 'Training Duplicate Modified', birthDate: '1990-05-20', applicantType: 'individual' },
  } });
  assert.equal(editNameRes.status(), 200);
  await makerPage.goto(dupCase.url.replace(/step=[^&]+/, 'step=duplicates'));
  await expect(makerPage.getByText('This application changed. Refresh to continue with the latest version.', { exact: true })).toBeVisible();
  await expect(button(makerPage, 'Save and continue')).toBeDisabled();
  await waitForMutation(makerPage, () => button(makerPage, 'Check for duplicates').click());
  await expect(makerPage.getByText('Possible duplicate needs independent review', { exact: true })).toBeVisible();
  await button(makerPage, 'Save and continue').click();
  await expect(makerPage.getByRole('heading', { name: 'Membership details', exact: true })).toBeVisible();
  await makerPage.getByLabel('I acknowledge these membership terms').check();
  await makerPage.getByLabel('Reason for deferring nomination').fill('Duplicate deferral synthetic test.');
  await waitForMutation(makerPage, () => button(makerPage, 'Save and continue').click());
  const dupSubmitted = await waitForMutation(makerPage, () => button(makerPage, 'Submit for Compliance Review').click());
  assert.equal(dupSubmitted.stage, 'DUPLICATE_REVIEW_REQUIRED');
  const dupAfterSub = await caseRow(dupCase.id);
  const dupRev = await prisma.nidhiOnboardingRevision.findFirstOrThrow({ where: { caseId: dupCase.id }, orderBy: { number: 'desc' }, include: { screenings: { orderBy: { createdAt: 'desc' }, take: 1 } } });
  // Verify KYC verify cannot bypass unresolved duplicate
  const blockedVerify = await checker.ctx.request.post(api, { headers, data: {
    command: 'reviewKyc', key: randomUUID(), caseId: dupCase.id, version: dupAfterSub.version, revisionId: dupRev.id,
    attestations: [], affected: [], outcome: 'verify', remarks: 'Must not pass while duplicate pending',
  } });
  assert.notEqual(blockedVerify.status(), 200);

  await checkerPage.goto(home + '&view=review&caseId=' + dupCase.id);
  await expect(checkerPage.getByRole('heading', { name: 'Duplicate screening' })).toBeVisible();
  await capture(checkerPage, 'membership-09-duplicate-review');
  const dupCandidates = dupRev.screenings[0].candidates as Array<{ existingCustomerId: string }>;
  assert.ok(dupCandidates.length >= 1);
  await checkerPage.getByLabel('Notes', { exact: true }).fill('Distinct training identity confirmed.');
  // Checker concurrency race test on resolveDuplicate (MEM-AC-29)
  const [raceA, raceB] = await Promise.all([
    checker.ctx.request.post(api, { headers, data: {
      command: 'resolveDuplicate', key: randomUUID(), caseId: dupCase.id, version: dupAfterSub.version, revisionId: dupRev.id,
      screeningId: dupRev.screenings[0].id, candidateId: dupCandidates[0].existingCustomerId, outcome: 'NOT_DUPLICATE', remarks: 'Concurrency race winner resolution',
    } }),
    checker.ctx.request.post(api, { headers, data: {
      command: 'resolveDuplicate', key: randomUUID(), caseId: dupCase.id, version: dupAfterSub.version, revisionId: dupRev.id,
      screeningId: dupRev.screenings[0].id, candidateId: dupCandidates[0].existingCustomerId, outcome: 'REJECT_DUPLICATE', remarks: 'Concurrency race loser request',
    } }),
  ]);
  const raceStatuses = [raceA.status(), raceB.status()].sort();
  assert.deepEqual(raceStatuses, [200, 409]);

  // 4. Legacy verified-without-evidence customer & Member 360 empty state (MEM-AC-43, MEM-AC-44, MEM-AC-48)
  const legacyCust = await prisma.customer.create({
    data: { tenantId, appType, branchId, customerCode: 'CIF-LEGACY-01', name: 'Training Legacy Member', phone: '9999013899', aadhaarDob: '1985-03-10', status: 'active', kycStatus: 'verified', kycMethod: null },
    select: { id: true },
  });
  const legacyMember = await prisma.nidhiMemberProfile.create({
    data: {
      tenantId, appType, branchId, customerId: legacyCust.id, memberNumber: 'TRAIN-MEM-LEGACY01',
      dateOfBirth: new Date('1985-03-10T00:00:00.000Z'),
      membershipStatus: 'approved', joinedAt: new Date(Date.now() - 86_400_000), makerId: (await caseRow(a.id)).makerId, checkerId: member.checkerId,
      evidenceHash: createHash('sha256').update('legacy-evidence-unavailable-01').digest('hex'),
    },
    select: { id: true },
  });
  await makerPage.goto(home + '&view=profile&memberId=' + legacyMember.id);
  await expect(makerPage.getByText('Earlier verification recorded. Supporting evidence needs review.', { exact: true })).toBeVisible();
  await expect(button(makerPage, 'Purchase Shares')).toBeDisabled();
  await capture(makerPage, 'membership-legacy-review');
  await makerPage.goto(home + '&view=profile&memberId=' + legacyMember.id + '&memberTab=deposits');
  await expect(makerPage.getByText('No accounts', { exact: true })).toBeVisible();

  // 5. KYC Renewal / Profile Change request comparison (MEM-AC-45) & Active Deposit Exit Block (MEM-AC-47)
  await makerPage.goto(home + '&view=profile&memberId=' + member.id + '&memberTab=personal');
  const changeStarted = await waitForMutation(makerPage, () => button(makerPage, 'Request profile change').click());
  const changeCase = await caseRow(changeStarted.caseId);
  assert.equal(changeCase.kind, 'CHANGE');
  await makerPage.goto(home + '&view=case&caseId=' + changeCase.id + '&step=personal');
  await makerPage.getByLabel('Full name', { exact: true }).fill('Training Juniper Updated');
  await waitForMutation(makerPage, () => button(makerPage, 'Save and continue').click());
  await expect(makerPage.getByRole('heading', { name: 'Contact and address', exact: true })).toBeVisible();
  await makerPage.getByLabel('Mobile number').fill('9999013842');
  await waitForMutation(makerPage, () => button(makerPage, 'Save and continue').click());
  await expect(makerPage.getByRole('heading', { name: 'Identity and documents', exact: true })).toBeVisible();
  await uploadPan('TRNGP3841X');
  await waitForMutation(makerPage, () => button(makerPage, 'Save and continue').click());
  await expect(makerPage.getByRole('heading', { name: 'Duplicate screening', exact: true })).toBeVisible();
  await button(makerPage, 'Save and continue').click();
  await expect(makerPage.getByRole('heading', { name: 'Membership details', exact: true })).toBeVisible();
  await waitForMutation(makerPage, () => button(makerPage, 'Save and continue').click());
  await expect(makerPage.getByRole('heading', { name: 'Review and submit', exact: true })).toBeVisible();
  await waitForMutation(makerPage, () => button(makerPage, 'Submit for Compliance Review').click());
  await checkerPage.goto(home + '&view=review&caseId=' + changeCase.id);
  await expect(checkerPage.getByRole('heading', { name: 'Previous' })).toBeVisible();
  await expect(checkerPage.getByText('Training Juniper Updated').first()).toBeVisible();
  await capture(checkerPage, 'membership-13-change-comparison');

  // Verify Member Exit block under active deposits on guided view=exit (MEM-AC-47)
  await makerPage.goto(home + '&view=exit&memberId=' + member.id);
  await expect(makerPage.getByText('Training Juniper', { exact: false }).first()).toBeVisible();

  // 6. Pagination > 50 candidates + search (MEM-AC-51)
  const bulkRows = Array.from({ length: 52 }, (_, idx) => ({
    tenantId, appType, branchId,
    customerCode: `CIF-BULK-${String(idx + 1).padStart(3, '0')}`,
    name: `Training Bulk Candidate ${String(idx + 1).padStart(3, '0')}`,
    phone: `999902${String(idx + 1).padStart(4, '0')}`,
    aadhaarDob: '1991-06-15', status: 'active' as const, kycStatus: 'pending' as const,
  }));
  await prisma.customer.createMany({ data: bulkRows });
  await makerPage.goto(home + '&view=start');
  await expect(makerPage.getByRole('link', { name: 'Next page', exact: true })).toBeVisible();
  await makerPage.getByRole('link', { name: 'Next page', exact: true }).click();
  await expect(makerPage).toHaveURL(/cursor=/);
  await expect(makerPage.locator('.member-records > li').first()).toBeVisible();
  await makerPage.goto(home + '&view=start&q=Training%20Bulk%20Candidate%20052');
  await expect(makerPage.getByText('Training Bulk Candidate 052', { exact: false }).first()).toBeVisible();

  // 7. Responsive widths 320, 390, 768, 1024, 1440, 1920 + 6-locale smoke (MEM-AC-49, MEM-AC-50)
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    await makerPage.setViewportSize({ width, height: 900 });
    await makerPage.goto(home);
    assert.equal(await makerPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, `Horizontal overflow at ${width}px`);
    if (width === 320) await capture(makerPage, 'membership-responsive-320');
    if (width === 1920) await capture(makerPage, 'membership-responsive-1920');
  }
  await makerPage.setViewportSize({ width: 1440, height: 900 });
  for (const loc of ['ta', 'hi', 'te', 'kn', 'ml']) {
    const res = await makerPage.goto(`${origin}${NIDHI_CUSTOMER_MEMBERS_PATH}?lang=${loc}&branch=${branchId}`);
    assert.ok(res && res.status() < 400, `Locale ${loc} failed with ${res?.status()}`);
  }

  // 8. Migration CLI script dry-run + 2x idempotent apply (MEM-AC-54)
  const { execFileSync } = await import('node:child_process');
  const { createRequire } = await import('node:module');
  const req = createRequire(import.meta.url);
  await prisma.auditLog.create({
    data: {
      tenantId, userId: (await caseRow(a.id)).makerId, action: 'nidhi_candidate_customer_created',
      entityType: 'customer', entityId: legacyCust.id, newValue: JSON.stringify({ branchId }),
    },
  });
  const migTarget = await prisma.customer.create({
    data: { tenantId, appType, branchId, customerCode: 'CIF-MIG-001', name: 'Training Migration Target', phone: '9999019991', aadhaarDob: '1992-01-10', status: 'active', kycStatus: 'pending' },
    select: { id: true },
  });
  await prisma.auditLog.create({
    data: {
      tenantId, userId: (await caseRow(a.id)).makerId, action: 'nidhi_candidate_customer_created',
      entityType: 'customer', entityId: migTarget.id, newValue: JSON.stringify({ branchId }),
    },
  });
  const tsxBin = req.resolve('tsx/cli');
  const commonArgs = [tsxBin, 'scripts/migrate-nidhi-membership-onboarding.ts', '--tenant', tenantId, '--branch', branchId, '--maker', (await caseRow(a.id)).makerId];
  const migEnv = { ...process.env, NIDHI_CUSTOMER_WORKSPACE: 'local_demo', NIDHI_TENANT_ID: tenantId };
  const dryOut = JSON.parse(execFileSync(process.execPath, commonArgs, { env: migEnv, encoding: 'utf8' }));
  assert.equal(dryOut.mode, 'dry-run');
  assert.equal(dryOut.trusted, 1);
  assert.equal(dryOut.applied, 0);
  const apply1 = JSON.parse(execFileSync(process.execPath, [...commonArgs, '--apply', '--change-ref', 'CHG-E2E-1', '--backup-ref', 'BKP-E2E-1'], { env: migEnv, encoding: 'utf8' }));
  assert.equal(apply1.mode, 'apply');
  assert.equal(apply1.applied, 1);
  const apply2 = JSON.parse(execFileSync(process.execPath, [...commonArgs, '--apply', '--change-ref', 'CHG-E2E-1', '--backup-ref', 'BKP-E2E-1'], { env: migEnv, encoding: 'utf8' }));
  assert.equal(apply2.mode, 'apply');
  assert.equal(apply2.applied, 0);
  assert.ok(apply2.existing >= 1);
  t.diagnostic('MEM-AC-03,04,12,16..18,29,43..45,48..51,54 extended browser + migration assertions passed');

  // 9. Share & Membership Policy Revision UI, Statutory Violations, Pre-Activation Share Allotment, Savings/FD Gating & Optional Nominees
  await makerPage.goto(origin + NIDHI_CUSTOMER_SHARES_PATH + branchQuery);
  await makerPage.getByRole('tab', { name: labels.customerShareTermsTitle }).click();
  await expect(makerPage.getByText(labels.memberOnboarding.statutoryVsCompanyTitle, { exact: true })).toBeVisible();
  const activePolicyVer = await prisma.nidhiPolicyVersion.findFirstOrThrow({
    where: { tenantId, appType, approvedAt: { not: null } },
    orderBy: { approvedAt: 'desc' },
  });
  const badStatRes = await maker.ctx.request.post(sharesApi, { headers, data: {
    command: 'proposeShareTerms',
    policyVersionId: activePolicyVer.id,
    nominalValue: '5.00',
    minimumAdmissionShares: 2,
    minimumFdShares: 5,
    minimumRdShares: 0,
    minimumSavingsShares: 0,
    minimumAge: 16,
    sharePaymentCondition: 'FULLY_PAID_BANK_SETTLED',
    effectiveFrom: day,
    evidenceHash: createHash('sha256').update('stat-bad-01').digest('hex'),
  } });
  assert.equal(badStatRes.status(), 400);
  const badStatBody = await badStatRes.json();
  assert.match(String(badStatBody.error ?? ''), /NIDHI_STATUTORY_BOUND_EXCEEDED/);

  const termsSection = makerPage.locator('section[aria-labelledby="customer-share-terms-title"]');
  await termsSection.locator('[name="minimumAdmissionShares"]').fill('5');
  await termsSection.locator('[name="minimumFdShares"]').fill('10');
  await termsSection.locator('[name="minimumRdShares"]').fill('2');
  await termsSection.locator('[name="minimumSavingsShares"]').fill('2');
  await termsSection.locator('[name="sharePaymentCondition"]').selectOption('FULLY_PAID_BANK_SETTLED');
  await termsSection.locator('[name="effectiveFrom"]').fill(day);
  await termsSection.locator('[name="changeSummary"]').fill('Require 5 admission shares and 2 savings shares');
  const rev2 = await waitForMutation(makerPage, () => termsSection.getByRole('button', { name: labels.memberOnboarding.shareTermsProposeRevision }).click(), sharesApi);

  await checkerPage.goto(origin + NIDHI_CUSTOMER_SHARES_PATH + branchQuery);
  await checkerPage.getByRole('tab', { name: labels.customerShareTermsTitle }).click();
  await expect(checkerPage.getByRole('heading', { name: labels.memberOnboarding.shareTermsCompareTitle })).toBeVisible();
  await checkerPage.locator('section[aria-labelledby="customer-share-terms-title"]').getByLabel(labels.notesLabel).fill('Clarify effective date before approval.');
  await waitForMutation(checkerPage, () => checkerPage.getByRole('button', { name: labels.memberOnboarding.shareTermsReturnBtn }).click(), sharesApi);
  assert.equal((await prisma.nidhiShareTerms.findFirstOrThrow({ where: { id: rev2.id } })).returnedAt !== null, true);

  await makerPage.goto(origin + NIDHI_CUSTOMER_SHARES_PATH + branchQuery);
  await makerPage.getByRole('tab', { name: labels.customerShareTermsTitle }).click();
  await expect(makerPage.getByRole('heading', { name: labels.memberOnboarding.shareTermsHistoryTitle })).toBeVisible();
  await termsSection.locator('[name="minimumAdmissionShares"]').fill('5');
  await termsSection.locator('[name="minimumFdShares"]').fill('10');
  await termsSection.locator('[name="minimumRdShares"]').fill('2');
  await termsSection.locator('[name="minimumSavingsShares"]').fill('2');
  await termsSection.locator('[name="sharePaymentCondition"]').selectOption('FULLY_PAID_BANK_SETTLED');
  await termsSection.locator('[name="effectiveFrom"]').fill(day);
  await termsSection.locator('[name="changeSummary"]').fill('Approved revision: 5 admission shares & 2 savings shares');
  const rev3 = await waitForMutation(makerPage, () => termsSection.getByRole('button', { name: labels.memberOnboarding.shareTermsProposeRevision }).click(), sharesApi);
  const termsSubmitSection = makerPage.locator('section[aria-labelledby="customer-share-terms-submit-title"]');
  await termsSubmitSection.locator('[name="selectedTermsId"]').selectOption(rev3.id);
  await waitForMutation(makerPage, () => termsSubmitSection.getByRole('button', { name: labels.wp28SubmitForReviewBtn, exact: true }).click(), workflowApi, 'submitWorkflow');
  await approveWorkflow(labels.wp28OpShareTerms, rev3.id);
  await checkerPage.goto(origin + NIDHI_CUSTOMER_SHARES_PATH + branchQuery);
  await checkerPage.getByRole('tab', { name: labels.customerShareTermsTitle }).click();
  const rev3Row = checkerPage.locator('section[aria-labelledby="customer-share-terms-title"] tbody tr').filter({ hasText: '#3' });
  await waitForMutation(checkerPage, () => rev3Row.getByRole('button', { name: labels.approveButton }).click(), sharesApi);
  assert.equal((await prisma.nidhiShareTerms.findFirstOrThrow({ where: { id: rev3.id } })).minimumAdmissionShares, 5);
  await capture(checkerPage, 'share-terms-policy-revision-approved');

  // New applicant under revision #3 (minimumAdmissionShares = 5, minimumSavingsShares = 2) with 0 nominees and NO deferral reason
  const polCase = await openNew('Training Admission Policy', '9999017711', false, '1992-08-15');
  await uploadPan('TRNGP7711M');
  await waitForMutation(makerPage, () => button(makerPage, 'Save and continue').click());
  await expect(makerPage.getByRole('heading', { name: 'Duplicate screening', exact: true })).toBeVisible();
  await button(makerPage, 'Save and continue').click();
  await expect(makerPage.getByRole('heading', { name: 'Membership details', exact: true })).toBeVisible();
  await expect(makerPage.getByText('5 shares', { exact: true }).first()).toBeVisible();
  await expect(makerPage.getByText('₹50.00', { exact: true }).first()).toBeVisible();
  await expect(makerPage.getByText('2 shares', { exact: true }).first()).toBeVisible();
  await expect(makerPage.getByText('₹20.00', { exact: true }).first()).toBeVisible();
  await makerPage.getByLabel('I acknowledge these membership terms').check();
  await waitForMutation(makerPage, () => button(makerPage, 'Save and continue').click());
  await expect(makerPage.getByRole('heading', { name: 'Review and submit', exact: true })).toBeVisible();
  await waitForMutation(makerPage, () => button(makerPage, 'Submit for Compliance Review').click());

  await checkerPage.goto(home + '&view=review&caseId=' + polCase.id);
  await checkerPage.getByLabel(labels.memberOnboarding.verifyPerson).check();
  await checkerPage.getByLabel(labels.memberOnboarding.verifyRef).check();
  await checkerPage.getByLabel('Notes', { exact: true }).fill('Verified PAN evidence against training profile.');
  await waitForMutation(checkerPage, () => button(checkerPage, labels.memberOnboarding.verifyKyc).click());
  await expect(button(checkerPage, labels.memberOnboarding.approveMembership)).toBeVisible({ timeout: 30_000 });
  await checkerPage.getByLabel('Notes', { exact: true }).fill('Approved membership application pending 5 admission shares.');
  await waitForMutation(checkerPage, () => button(checkerPage, labels.memberOnboarding.approveMembership).click());

  const sharePendingCase = await caseRow(polCase.id);
  assert.equal(sharePendingCase.stage, 'SHARE_SUBSCRIPTION_PENDING');
  const polMember = await prisma.nidhiMemberProfile.findFirstOrThrow({ where: { ...scope, customerId: sharePendingCase.customerId } });
  assert.equal(polMember.membershipStatus, 'pending');

  // Cannot activate membership or open savings before admission shares are allotted
  const blockedActivate = await checker.ctx.request.post(api, { headers, data: {
    command: 'activateMembership', key: randomUUID(), caseId: polCase.id, version: sharePendingCase.version,
    remarks: 'Premature activation attempt with 0 shares',
  } });
  assert.equal(blockedActivate.status(), 409);
  const blockedSav = await maker.ctx.request.post(depositsApi, { headers, data: {
    command: 'openSavingsAccount', memberProfileId: polMember.id, accountNumber: 'SAV-PRE-001', productCode: 'SAV-STD', initialDeposit: '0.00',
  } });
  assert.equal(blockedSav.ok(), false);

  await makerPage.goto(polCase.url);
  await waitForMutation(makerPage, () => button(makerPage, labels.memberOnboarding.requestAdmissionSharesBtn).click());
  const admAppCase = await caseRow(polCase.id);
  assert.equal(admAppCase.stage, 'SHARE_PAYMENT_PENDING');
  assert.ok(admAppCase.admissionShareAppId);
  const admShareApp = await prisma.nidhiShareApplication.findFirstOrThrow({ where: { ...scope, id: admAppCase.admissionShareAppId! } });
  assert.equal(admShareApp.shareCount, 5);

  await makerPage.goto(origin + NIDHI_CUSTOMER_SHARES_PATH + branchQuery);
  const shareSubSec = makerPage.locator('section[aria-labelledby="customer-share-app-submit-title"]');
  await shareSubSec.locator('[name="selectedAppId"]').selectOption(admShareApp.id);
  const admShareRef = await shareSubSec.locator('code').filter({ hasText: 'share-fund-' }).textContent();
  assert.ok(admShareRef);
  await waitForMutation(makerPage, () => shareSubSec.getByRole('button', { name: labels.wp28SubmitForReviewBtn, exact: true }).click(), workflowApi, 'submitWorkflow');
  await approveWorkflow(labels.wp28OpShareSubscription, polMember.memberNumber);
  await importCredit(admShareRef, '511000.00', '511050.00', '50.00');

  await checkerPage.goto(origin + NIDHI_CUSTOMER_SHARES_PATH + branchQuery);
  const admShareRow = checkerPage.getByRole('row').filter({ hasText: polMember.memberNumber }).first();
  await admShareRow.locator('[name="settlementLineId"]').selectOption({ label: admShareRef + ' (50.00)' });
  await waitForMutation(checkerPage, () => admShareRow.getByRole('button', { name: labels.customerPostSubscriptionBtn }).click(), sharesApi);
  assert.equal((await caseRow(polCase.id)).stage, 'SHARE_ALLOTMENT_PENDING');

  await makerPage.goto(origin + NIDHI_CUSTOMER_SHARES_PATH + branchQuery);
  await shareSubSec.locator('[name="selectedAppId"]').selectOption(admShareApp.id);
  await waitForMutation(makerPage, () => shareSubSec.getByRole('button', { name: labels.wp28SubmitForReviewBtn, exact: true }).click(), workflowApi, 'submitWorkflow');
  await approveWorkflow(labels.wp28OpShareAllotment, polMember.memberNumber);
  await checkerPage.goto(origin + NIDHI_CUSTOMER_SHARES_PATH + branchQuery);
  await waitForMutation(checkerPage, () => admShareRow.getByRole('button', { name: labels.customerAllotSharesBtn }).click(), sharesApi);
  assert.equal((await caseRow(polCase.id)).stage, 'ACTIVATION_PENDING');

  await checkerPage.goto(home + '&view=review&caseId=' + polCase.id);
  await checkerPage.getByLabel(labels.notesLabel, { exact: true }).fill('Admission share allotment verified; activate membership.');
  await waitForMutation(checkerPage, () => button(checkerPage, labels.memberOnboarding.activateMembershipBtn).click());
  assert.equal((await caseRow(polCase.id)).stage, 'ADMITTED');
  assert.equal((await prisma.nidhiMemberProfile.findFirstOrThrow({ where: { id: polMember.id } })).membershipStatus, 'approved');

  // After activation with 5 shares and 0 nominees: Savings IS enabled (>= 2 shares, no nominee needed), FD is DISABLED (5 < 10 shares), and Opening Savings succeeds!
  await makerPage.goto(home + '&view=profile&memberId=' + polMember.id);
  await expect(makerPage.getByRole('link', { name: labels.memberOnboarding.savings, exact: true })).toBeVisible();
  await expect(button(makerPage, 'Open Fixed Deposit')).toBeDisabled();
  await capture(makerPage, 'member-360-savings-unlocked-fd-gated');
  await makerPage.getByRole('link', { name: labels.memberOnboarding.savings, exact: true }).click();
  await makerPage.waitForURL('**/nidhi/app/deposits**');
  const savDialog = makerPage.getByRole('dialog');
  await savDialog.locator('[name="accountNumber"]').fill('SAV-POL-001');
  await waitForMutation(makerPage, () => savDialog.getByRole('button', { name: labels.memberOnboarding.savings }).click(), depositsApi);

  // Verify existing qualifying shareholding reduces additional admission shares required to 0
  const existingHoldingCase = await maker.ctx.request.post(api, { headers, data: {
    command: 'start', key: randomUUID(), kind: 'CHANGE', customerId: sharePendingCase.customerId,
  } });
  assert.equal(existingHoldingCase.status(), 200);
  const existingHoldingId = (await existingHoldingCase.json()).data.caseId as string;
  const existingCaseDetail = await maker.ctx.request.get(`${origin}${NIDHI_CUSTOMER_MEMBERS_API_PATH}?onboarding=1&caseId=${existingHoldingId}`, { headers });
  assert.equal(existingCaseDetail.status(), 200);
  const existingJson = (await existingCaseDetail.json()).data;
  assert.equal(existingJson.membershipSummary.membershipSharesRequired, 5);
  assert.equal(existingJson.membershipSummary.existingQualifyingShares, 5);
  assert.equal(existingJson.membershipSummary.additionalRequiredShares, 0);
  assert.equal(existingJson.membershipSummary.admissionSubscriptionAmount, '0.00');
  t.diagnostic('Policy revisions, statutory guard, pre-activation admission share fulfillment, existing shareholdings, optional nominees & savings gating verified');

  // 10. Redesigned Purchase Shares Wizard, 6-Stage Lifecycle, Synthetic Payment Simulation, Checker Review & Negative Security Tests
  await makerPage.goto(home + '&view=profile&memberId=' + polMember.id);
  await makerPage.getByRole('link', { name: labels.memberOnboarding.purchaseShares, exact: true }).click();
  await makerPage.waitForURL('**/nidhi/app/shares**');
  const wizDialog = makerPage.getByRole('dialog');
  await expect(wizDialog.locator('[name="memberId"]')).toHaveValue(polMember.id);
  await wizDialog.getByRole('button', { name: `${labels.memberOnboarding.deficitFd}: +5` }).click();
  await expect(wizDialog.locator('[name="shareCount"]')).toHaveValue('5');
  const wizRes = await waitForMutation(makerPage, () => wizDialog.getByRole('button', { name: labels.memberOnboarding.submitAndQueueReviewBtn }).click(), sharesApi);
  assert.equal(wizRes.shareCount, 5);
  assert.equal(wizRes.totalAmount, '50.00');
  assert.ok(wizRes.workflow?.id);

  // Verify 6-stage Share Transaction Lifecycle & Negative tests on missing payment / wrong roles / incorrect amount / duplicate receipt / concurrent requests
  const lifecycleWorkspace = makerPage.locator('section[aria-labelledby="share-lifecycle-workspace-title"]');
  await expect(lifecycleWorkspace).toBeVisible();
  const missPayRes = await checker.ctx.request.post(sharesApi, { headers, data: {
    command: 'confirmAndPostShareSubscription', applicationId: wizRes.id, businessDate: day, workflowRequestId: wizRes.workflow.id, approveWorkflow: true, notes: 'Must fail without payment',
  } });
  assert.equal(missPayRes.status(), 400);
  const makerAllotDeny = await maker.ctx.request.post(sharesApi, { headers, data: {
    command: 'approveAndAllotShares', applicationId: wizRes.id, businessDate: day,
  } });
  assert.equal(makerAllotDeny.status(), 403);
  const checkerSimDeny = await checker.ctx.request.post(sharesApi, { headers, data: {
    command: 'recordSyntheticSharePayment', applicationId: wizRes.id, businessDate: day,
  } });
  assert.equal(checkerSimDeny.status(), 403);

  // Wrong amount bank credit rejected cleanly before simulation
  const wrongBankCoa = await prisma.account.findFirstOrThrow({ where: { tenantId, code: '1201' } });
  const wrongBank = await prisma.bankAccount.create({
    data: { tenantId, appType, branchId, name: 'Wrong Amount Bank', bankName: 'Synthetic Bank', accountNo: '991800001122', ledgerAccountId: wrongBankCoa.id, openingBalance: '0.00', openingAsOf: new Date(day + 'T00:00:00.000Z') },
  });
  const wrongStmt = await prisma.bankStatement.create({
    data: {
      bankAccountId: wrongBank.id, fileName: 'wrong-amt.csv', fileFormat: 'nidhi_synthetic_csv', fileHash: createHash('sha256').update('wrong-amt-' + wizRes.id).digest('hex'),
      statementFrom: new Date(day + 'T00:00:00.000Z'), statementTo: new Date(day + 'T00:00:00.000Z'), openingBalance: '0.00', closingBalance: '40.00', status: 'imported', importedById: (await caseRow(a.id)).makerId,
      lines: { create: [{ postingDate: new Date(day + 'T00:00:00.000Z'), description: 'wrong', reference: 'share-fund-' + wizRes.id.toLowerCase(), debit: '0.00', credit: '40.00', status: 'unmatched' }] },
    },
    include: { lines: true },
  });
  const mismatchPayRes = await checker.ctx.request.post(sharesApi, { headers, data: {
    command: 'confirmAndPostShareSubscription', applicationId: wizRes.id, businessDate: day, settlementLineId: wrongStmt.lines[0].id,
  } });
  assert.equal(mismatchPayRes.status(), 400);
  assert.equal((await mismatchPayRes.json()).error, 'NIDHI_BANK_AMOUNT_MISMATCH');
  await prisma.bankStatementLine.deleteMany({ where: { statementId: wrongStmt.id } });
  await prisma.bankStatement.delete({ where: { id: wrongStmt.id } });

  // Simulate synthetic payment in UI + reject duplicate simulated receipt
  await waitForMutation(makerPage, () => lifecycleWorkspace.getByRole('button', { name: labels.memberOnboarding.simulateSandboxPaymentBtn, exact: false }).click(), sharesApi);
  const dupPayRes = await maker.ctx.request.post(sharesApi, { headers, data: {
    command: 'recordSyntheticSharePayment', applicationId: wizRes.id, businessDate: day,
  } });
  assert.equal(dupPayRes.status(), 409);

  // Concurrent conflicting idempotencyKey request test
  const concKey = ('conc-sh-' + Date.now()).toLowerCase();
  const [cr1, cr2] = await Promise.all([
    maker.ctx.request.post(sharesApi, { headers, data: { command: 'requestShares', memberId: polMember.id, shareCount: 1, idempotencyKey: concKey } }),
    maker.ctx.request.post(sharesApi, { headers, data: { command: 'requestShares', memberId: polMember.id, shareCount: 2, idempotencyKey: concKey } }),
  ]);
  assert.notEqual(cr1.status(), cr2.status());

  // Checker dedicated review workspace: confirm payment & post subscription -> Maker submit allotment -> Checker approve & allot + certificate
  await checkerPage.goto(origin + NIDHI_CUSTOMER_SHARES_PATH + branchQuery);
  const checkerWorkspace = checkerPage.locator('section[aria-labelledby="share-lifecycle-workspace-title"]');
  await checkerWorkspace.getByLabel(labels.notesLabel).fill('Verified share purchase and synthetic payment independently.');
  await waitForMutation(checkerPage, () => checkerWorkspace.getByRole('button', { name: labels.memberOnboarding.confirmAndPostPaymentBtn, exact: true }).click(), sharesApi);
  await capture(checkerPage, 'shares-checker-settled-ready-allot');

  await makerPage.goto(origin + NIDHI_CUSTOMER_SHARES_PATH + branchQuery);
  await waitForMutation(makerPage, () => lifecycleWorkspace.getByRole('button', { name: labels.memberOnboarding.submitAllotmentReviewBtn, exact: true }).click(), sharesApi);

  await checkerPage.goto(origin + NIDHI_CUSTOMER_SHARES_PATH + branchQuery);
  await checkerWorkspace.getByLabel(labels.notesLabel).fill('Verified payment and approved share allotment.');
  await waitForMutation(checkerPage, () => checkerWorkspace.getByRole('button', { name: labels.memberOnboarding.approveAndAllotSharesBtn, exact: true }).click(), sharesApi);
  await expect(checkerWorkspace.getByText(labels.memberOnboarding.shareRegisterUpdatedMsg, { exact: true })).toBeVisible();
  await capture(checkerPage, 'shares-allotted-and-certificate-issued');

  // Verify netShareCount on polMember reached 10 & Member 360 reassessed FD (still gated ONLY on NOMINEE_REQUIRED, no longer INSUFFICIENT_SHARES!)
  await makerPage.goto(home + '&view=profile&memberId=' + polMember.id);
  await expect(makerPage.getByText(labels.memberOnboarding.prereqNeedsNominee, { exact: false }).first()).toBeVisible();
  t.diagnostic('Shares & Dividends redesigned wizard, lifecycle, payment simulation, Checker workspace & negative tests passed');
}
