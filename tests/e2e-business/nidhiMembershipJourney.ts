import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { expect, type BrowserContext, type Page } from '@playwright/test';
import sharp from 'sharp';
import type { TestContext } from 'node:test';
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
  async function waitForMutation(page: Page, click: () => Promise<unknown>, endpoint = api) {
    const [response] = await Promise.all([page.waitForResponse((item) => { const path = new URL(item.url()); const target = new URL(endpoint); return path.pathname === target.pathname && (!target.search || path.search === target.search) && item.request().method() === 'POST'; }), click()]);
    assert.equal(response.ok(), true, 'Mutation response ' + await response.text());
    return (await response.json()).data;
  }
  async function openNew(name: string, phone: string) {
    await makerPage.goto(home);
    await makerPage.getByRole('link', { name: 'Add Member', exact: true }).click();
    const created = await waitForMutation(makerPage, () => button(makerPage, 'Start new application').click());
    await expect(makerPage.getByRole('heading', { name: 'Personal details' })).toBeVisible();
    await makerPage.getByLabel('Full name', { exact: true }).fill(name);
    await makerPage.getByLabel('Date of birth', { exact: true }).fill('1990-05-20');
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
  const a = await openNew('Training Juniper', '9999013841');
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
  const admitted = await caseRow(a.id);
  const member = await prisma.nidhiMemberProfile.findFirstOrThrow({ where: { ...scope, id: admitted.memberId! } });
  assert.equal(admitted.stage, 'ADMITTED');
  assert.equal(member.membershipStatus, 'approved');
  assert.ok(member.joinedAt && member.checkerId !== member.makerId);
  assert.equal(await prisma.nidhiMemberProfile.count({ where: { ...scope, customerId: member.customerId } }), 1);
  assert.equal(await prisma.nidhiFinancialEvent.count({ where: scope }), before);
  assert.equal((await caseRow(b.id)).stage, 'DRAFT');
  await makerPage.goto(home + '&view=profile&memberId=' + member.id);
  await expect(makerPage.getByRole('heading', { name: 'Training Juniper', exact: true })).toBeVisible();
  await expect(button(makerPage, 'Open Fixed Deposit')).toBeDisabled();
  await expect(makerPage.getByRole('link', { name: 'Share Subscription Request' })).toBeVisible();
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
    await makerPage.goto(origin + NIDHI_CUSTOMER_ACCOUNTING_PATH + branchQuery);
    await makerPage.getByRole('tab', { name: labels.customerBankSplitTitle }).click();
    const form = makerPage.locator('section[aria-labelledby="customer-bank-statement-import"]');
    await form.getByLabel(labels.customerBankAccountLabel).selectOption({ label: 'WP28 Treasury Bank' });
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
      .filter({ has: checkerPage.getByRole('button', { name: labels.customerStatementConfirm }) });
    await entry.locator('summary').click();
    await waitForMutation(checkerPage, () => entry.getByRole('button', { name: labels.customerStatementConfirm }).click(), financeApi);
  }

  await makerPage.setViewportSize({ width: 1440, height: 900 });
  await makerPage.goto(a.url);
  await waitForMutation(makerPage, () => button(makerPage, labels.customerProposeNomineesBtn).click());
  await approveWorkflow(labels.wp28OpVerifyNominees, admitted.caseRef);
  await checkerPage.goto(home + '&view=nominees&memberId=' + member.id);
  await waitForMutation(checkerPage, () => button(checkerPage, labels.customerVerifyNomineesBtn).click(), origin + NIDHI_CUSTOMER_MEMBERS_API_PATH);

  await makerPage.goto(home + '&view=profile&memberId=' + member.id);
  await makerPage.getByRole('link', { name: labels.customerRequestSharesTitle, exact: true }).click();
  const shareForm = makerPage.getByRole('dialog');
  await expect(shareForm.locator('[name="memberId"]')).toHaveValue(member.id);
  await shareForm.locator('[name="shareCount"]').fill('10');
  const share = await waitForMutation(makerPage, () => shareForm.getByRole('button', { name: labels.customerRequestSharesBtn }).click(), sharesApi);
  const shareSubmit = makerPage.locator('section[aria-labelledby="customer-share-app-submit-title"]');
  await shareSubmit.locator('[name="selectedAppId"]').selectOption(share.id);
  const shareRef = await shareSubmit.locator('code').filter({ hasText: 'share-fund-' }).textContent();
  assert.ok(shareRef);
  await waitForMutation(makerPage, () => shareSubmit.getByRole('button', { name: labels.wp28SubmitForReviewBtn, exact: true }).click(), workflowApi);
  await approveWorkflow(labels.wp28OpShareSubscription, member.memberNumber);
  await importCredit(shareRef, '510200.00', '510300.00', '100.00');

  await checkerPage.goto(origin + NIDHI_CUSTOMER_SHARES_PATH + branchQuery);
  const shareRow = checkerPage.getByRole('row').filter({ hasText: member.memberNumber }).first();
  await shareRow.locator('[name="settlementLineId"]').selectOption({ label: shareRef + ' (100.00)' });
  await waitForMutation(checkerPage, () => shareRow.getByRole('button', { name: labels.customerPostSubscriptionBtn }).click(), sharesApi);
  await makerPage.goto(origin + NIDHI_CUSTOMER_SHARES_PATH + branchQuery);
  await shareSubmit.locator('[name="selectedAppId"]').selectOption(share.id);
  await waitForMutation(makerPage, () => shareSubmit.getByRole('button', { name: labels.wp28SubmitForReviewBtn, exact: true }).click(), workflowApi);
  await approveWorkflow(labels.wp28OpShareAllotment, member.memberNumber);
  await checkerPage.goto(origin + NIDHI_CUSTOMER_SHARES_PATH + branchQuery);
  await waitForMutation(checkerPage, () => shareRow.getByRole('button', { name: labels.customerAllotSharesBtn }).click(), sharesApi);
  const actualShares = await prisma.nidhiShareAllotment.findFirstOrThrow({ where: { ...scope, memberProfileId: member.id } });
  assert.equal(actualShares.shareCount, 10);

  await makerPage.goto(home + '&view=profile&memberId=' + member.id);
  await makerPage.getByRole('link', { name: 'Open Fixed Deposit', exact: true }).click();
  const depositForm = makerPage.getByRole('dialog');
  await waitForMutation(makerPage, () => depositForm.getByRole('button', { name: labels.opsQuote, exact: true }).click(), depositsApi);
  await expect(depositForm.locator('[name="memberId"]')).toHaveValue(member.id);
  const deposit = await waitForMutation(makerPage, () => depositForm.locator('section[aria-labelledby="customer-apply-deposit-title"] button[type="submit"]').click(), depositsApi);
  const account = await prisma.nidhiDepositAccount.findFirstOrThrow({ where: { ...scope, id: deposit.id, memberProfileId: member.id } });
  await makerPage.keyboard.press('Escape');
  const depositSubmit = makerPage.locator('section[aria-labelledby="customer-deposit-maker-submit-title"]');
  await depositSubmit.locator('[name="decisionAccountId"]').selectOption(account.id);
  await waitForMutation(makerPage, () => depositSubmit.getByRole('button', { name: labels.wp28SubmitForReviewBtn, exact: true }).click(), workflowApi);
  await approveWorkflow(labels.wp28OpOpenDeposit, account.accountNumber);
  await checkerPage.goto(origin + NIDHI_CUSTOMER_DEPOSITS_PATH + branchQuery);
  const fdRow = checkerPage.getByRole('row').filter({ hasText: account.accountNumber });
  await waitForMutation(checkerPage, () => fdRow.getByRole('button', { name: labels.approveButton, exact: true }).click(), depositsApi);

  await makerPage.goto(origin + NIDHI_CUSTOMER_DEPOSITS_PATH + branchQuery);
  await depositSubmit.locator('[name="decisionAccountId"]').selectOption(account.id);
  const fundingRef = await depositSubmit.locator('code').filter({ hasText: 'fd-fund-' }).textContent();
  assert.ok(fundingRef);
  const moneyIn = account.contractedAmount.toFixed(2);
  await waitForMutation(makerPage, () => depositSubmit.getByRole('button', { name: labels.wp28SubmitForReviewBtn, exact: true }).click(), workflowApi);
  await approveWorkflow(labels.wp28OpFundFixedDeposit, account.accountNumber);
  await importCredit(fundingRef, '510300.00', account.contractedAmount.plus('510300.00').toFixed(2), moneyIn);
  await checkerPage.goto(origin + NIDHI_CUSTOMER_DEPOSITS_PATH + branchQuery);
  await fdRow.locator('[name="settlementLineId"]').selectOption({ label: fundingRef + ' (' + moneyIn + ')' });
  await waitForMutation(checkerPage, () => fdRow.getByRole('button', { name: labels.customerFundDepositBtn, exact: true }).click(), depositsApi);
  assert.equal((await prisma.nidhiDepositAccount.findFirstOrThrow({ where: { ...scope, id: account.id } })).status, 'active');
  const [ledger] = await prisma.$queryRaw<{ debit: string; credit: string }[]>`
    SELECT CAST(SUM(lines.debit) AS CHAR) AS debit, CAST(SUM(lines.credit) AS CHAR) AS credit
    FROM journal_lines lines JOIN journal_entries entries ON entries.id = lines.entry_id
    WHERE entries.tenant_id = ${tenantId} AND entries.app_type = ${appType} AND entries.branch_id = ${branchId}
  `;
  assert.equal(ledger.debit, ledger.credit);
  assert.equal(await prisma.nidhiFinancialEvent.count({ where: scope }), before + 3);
  t.diagnostic('MEM-AC-41,42,55 browser share receipt and allotment, contextual fixed deposit, independently reviewed bank funding, balanced ledger');
}
