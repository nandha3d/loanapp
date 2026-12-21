import { en } from '../i18n/en';
import {
  NIDHI_CUSTOMER_ACCOUNTING_PATH, NIDHI_CUSTOMER_APP_PATH,
  NIDHI_CUSTOMER_COLLECTIONS_PATH, NIDHI_CUSTOMER_COMPANY_SETUP_PATH, NIDHI_CUSTOMER_COMPLIANCE_PATH,
  NIDHI_CUSTOMER_DEPOSITS_PATH, NIDHI_CUSTOMER_LENDING_PATH, NIDHI_CUSTOMER_MEMBERS_PATH,
  NIDHI_CUSTOMER_SANDBOX_PATH, NIDHI_CUSTOMER_SHARES_PATH, NIDHI_CUSTOMER_TELLER_PATH,
} from '../lib/nidhi/edition';

export type CaptureRole = 'maker' | 'checker' | 'teller' | 'viewer';
type Action = { tab: string } | { button: string; exact?: boolean };
type Screen = {
  id: string;
  title: string;
  role: CaptureRole;
  path: string;
  target: string;
  state: string;
  actions?: Action[];
  evidence?: string;
  selectedValue?: string;
};

export function onboardingScreens(fixture: {
  memberId: string;
  memberNumber: string;
  reviewCaseId: string | null;
  fdNumber: string;
  rdNumber: string;
  reviewDepositNumber: string;
  fundingDepositNumber: string;
  savingsNumber: string;
}): Screen[] {
  const n = en.nidhi;
  const d = n.dep;
  const setup = NIDHI_CUSTOMER_COMPANY_SETUP_PATH;
  const deposits = NIDHI_CUSTOMER_DEPOSITS_PATH;
  const lending = NIDHI_CUSTOMER_LENDING_PATH;
  const profile = `${NIDHI_CUSTOMER_MEMBERS_PATH}?view=profile&memberId=${encodeURIComponent(fixture.memberId)}`;
  const application = (kind: 'FD' | 'RD') => `${deposits}?member=${encodeURIComponent(fixture.memberId)}&kind=${kind}`;
  const screens: Screen[] = [];

  function setupScreens(phase: number, rows: [string, CaptureRole, string, string, string?][]) {
    rows.forEach(([title, role, group, state, evidence], index) => {
      const id = `P${phase}-S${String(index + 1).padStart(2, '0')}`;
      const tab = phase === 1 ? 'section' : 'tab';
      screens.push({ id, title, role, path: `${setup}?phase=${phase}&${tab}=${group}&screen=${id}`,
        target: `[data-testid="screen-${id.toLowerCase()}"]`, state, evidence });
    });
  }

  setupScreens(1, [
    ['Company setup overview', 'maker', 'overview', 'Company setup and next actions'],
    ['Legal identity wizard', 'maker', 'legal', 'Legal identity and evidence entry'],
    ['Identity review and governance', 'checker', 'legal', 'Submitted legal identity pending independent review', 'U65990TN2017PLC100102'],
    ['Regulatory library', 'checker', 'applicability', 'Regulatory sources'],
    ['Company applicability wizard', 'maker', 'applicability', 'Applicability inputs'],
    ['Policy version comparison', 'checker', 'applicability', 'Version comparison'],
    ['Independent statutory review', 'checker', 'applicability', 'Statutory review panel'],
    ['Financial inputs wizard', 'maker', 'financials', 'Audited financial inputs'],
    ['Financial reconciliation', 'maker', 'financials', 'NOF reconciliation'],
    ['Independent financial review', 'checker', 'financials', 'Audited input review'],
    ['Reserve reference date and ledger', 'maker', 'reserve', 'Rule 14 reference and ledger'],
    ['Eligible investment schedule', 'maker', 'reserve', 'Eligible reserve evidence'],
    ['Reserve review and compliance', 'checker', 'reserve', 'Independent reserve review'],
    ['Phase 1 readiness', 'checker', 'readiness', 'Company readiness and Phase 2 handoff'],
  ]);
  setupScreens(2, [
    ['Operational setup overview', 'maker', 'overview', 'Branch and financial setup readiness'],
    ['Setup task review', 'checker', 'tasks', 'Independent setup review queue'],
    ['Branch register', 'maker', 'sec05', 'Head office and branch register'],
    ['Branch eligibility', 'maker', 'sec05', 'Eligibility proposal'],
    ['Branch approval limits', 'checker', 'sec05', 'Approval limits and review'],
    ['Staff directory and invite', 'checker', 'sec05', 'Staff directory and invite controls'],
    ['Authority handover', 'checker', 'sec05', 'Role grants and handover'],
    ['Bank account registry', 'maker', 'sec06', 'Scoped settlement bank accounts'],
    ['Chart and opening balances', 'maker', 'sec06', 'Posting map and opening balances'],
    ['Periods and calendar', 'maker', 'sec06', 'Accounting and business dates'],
    ['Bank statement matching', 'checker', 'sec06', 'Independent statement verification'],
    ['Teller and vault', 'teller', 'sec06', 'Teller shift setup'],
    ['Operating verification and close', 'checker', 'sec06', 'Close verification and blockers'],
    ['Membership and share policy', 'maker', 'sec07', 'Policy proposal'],
    ['Authorised capital', 'checker', 'sec07', 'Capital and share terms'],
    ['Policy review comparison', 'checker', 'sec07', 'Independent share terms review'],
    ['Member onboarding integration', 'maker', 'sec07', 'Membership entry handoff'],
    ['Share purchase and holdings', 'maker', 'sec07', 'Share purchase handoff and controls'],
  ]);
  setupScreens(3, [
    ['Financial policy readiness', 'maker', 'overview', 'Policy checklist and dependencies'],
    ['Review inbox and handoff', 'checker', 'tasks', 'Independent review and version history'],
    ['Deposit policy overview', 'maker', 'limits', 'Company liability limits'],
    ['Policy limits wizard', 'maker', 'limits', 'Limits proposal and inputs'],
    ['Capacity and diagnostics', 'maker', 'limits', 'Available deposit capacity'],
    ['Independent limits review', 'checker', 'limits', 'Limits review and exceptions'],
    ['Tax policy catalogue', 'maker', 'tax', 'Tax version catalogue', 'capture-resident-tax'],
    ['Tax rules and declarations', 'maker', 'tax', 'Tax policy and declaration editor'],
    ['Tax simulator and review', 'checker', 'tax', 'Simulation and independent review controls'],
    ['Tax reconciliation', 'checker', 'tax', 'Tax event reconciliation'],
    ['Closure and maturity catalogue', 'maker', 'closure', 'Closure policy awaiting independent review', 'capture-fd-closure'],
    ['Closure rule editor', 'maker', 'closure', 'Rule proposal inputs'],
    ['Settlement simulator and approval', 'checker', 'closure', 'Settlement simulation and review'],
    ['Account closure and renewal handoff', 'maker', 'closure', 'Account servicing handoff'],
    ['Document template library', 'maker', 'disclosures', 'Disclosure template versions', 'capture-deposit-disclosure'],
    ['Template editor and review', 'maker', 'disclosures', 'Disclosure template editor'],
    ['Member acceptance and evidence', 'maker', 'disclosures', 'Member disclosure acceptance evidence'],
    ['Issued document archive', 'viewer', 'disclosures', 'Read-only document archive'],
  ]);

  function add(id: string, title: string, role: CaptureRole, path: string, target: string,
    state: string, actions?: Action[], evidence?: string, selectedValue?: string) {
    screens.push({ id, title, role, path, target, state, actions, evidence, selectedValue });
  }

  const heading = (name: string) => `:is(h1,h2,h3):text-is(${JSON.stringify(name)})`;
  const contains = (text: string) => `:is(h1,h2,h3):has-text(${JSON.stringify(text)})`;
  const account = (number: string) => [{ button: number }];
  const sav = `${deposits}?tab=savings`;
  const fd = `${deposits}?tab=accounts`;
  const rd = `${deposits}?tab=rd`;
  const payout = `${deposits}?tab=payouts`;
  const scheme = `${deposits}?tab=schemes`;
  const termTab = [{ tab: n.lendingTermsTitle }];
  const custodyTab = [{ tab: n.collateralCustodyTab }];

  add('P4-S01', 'Product readiness', 'checker', `${setup}?phase=4`, '[data-phase4-hydrated="1"]', 'Product and operation readiness');
  add('P4-S02', 'Scheme catalogue', 'maker', `${scheme}&sub=catalogue`, 'main table', 'Published scheme catalogue', undefined, 'demo-fd');
  add('P4-S03', 'Scheme builder', 'maker', `${scheme}&sub=builder&kind=FD`, 'main [role="tablist"]', 'Fixed deposit scheme builder');
  add('P4-S04', 'RD chart reconciliation', 'checker', `${scheme}&sub=charts`, contains('Chart'), 'RD chart reconciliation workspace', undefined, 'synthetic-rd-chart.xlsx');
  add('P4-S05', 'Independent scheme review', 'checker', `${scheme}&sub=review`, contains('Review'), 'Scheme review queue', undefined, 'capture-fd-review-scheme');
  add('P4-S06', 'Member 360 product actions', 'maker', profile, 'main h1', 'Approved member with product actions', undefined, fixture.memberNumber);
  add('P4-S07', 'FD opening wizard', 'maker', application('FD'), heading(d.openDepositWizardTitle), 'Fixed deposit opening wizard', [{ button: d.stepScheme, exact: false }], 'demo-fd');
  add('P4-S08', 'RD opening wizard', 'maker', application('RD'), heading(d.openDepositWizardTitle), 'Recurring deposit opening wizard', [{ button: d.stepScheme, exact: false }], 'demo-rd');
  add('P4-S09', 'Application review detail', 'checker', `${deposits}?tab=applications`, contains(fixture.reviewDepositNumber), 'Application awaiting independent review', account(fixture.reviewDepositNumber), 'approval_pending');
  add('P4-S10', 'Funding and settlement', 'checker', fd, contains(fixture.fundingDepositNumber), 'Approved application awaiting funding', account(fixture.fundingDepositNumber), 'funding_pending');
  add('P4-S11', 'Fixed deposit Account 360', 'viewer', fd, contains(fixture.fdNumber), 'Funded fixed deposit account', account(fixture.fdNumber), 'active');
  add('P4-S12', 'Recurring deposit Account 360', 'viewer', rd, contains(fixture.rdNumber), 'Funded recurring deposit and installment schedule', account(fixture.rdNumber), 'active');
  add('P4-S13', 'Recurring deposit collections', 'checker', rd, heading(d.tabRdCollections), 'Recurring deposit installment allocation controls', account(fixture.rdNumber));
  add('P4-S14', 'Accrual and payout centre', 'checker', payout, heading(d.periodicPayoutsTitle), 'Accrual and scheduled payout controls');
  add('P4-S15', 'Maturity, closure and renewal', 'maker', `${deposits}?tab=maturity`, heading(d.maturitySettlementTitle), 'Maturity and settlement quote controls');
  add('P4-S16', 'Deposit documents', 'viewer', `${deposits}?tab=certificates`, 'main table', 'Deposit certificates');
  add('P4-S17', 'Savings schemes', 'checker', sav, contains('P4-S17'), 'Scheme version and approval');
  add('P4-S18', 'Savings opening', 'maker', sav, contains('P4-S18'), 'Savings account opening');
  add('P4-S19', 'Savings Account 360', 'viewer', sav, contains('P4-S19'), 'Savings account and cleared balances', undefined, undefined, fixture.savingsNumber);
  add('P4-S20', 'Savings transaction review', 'checker', sav, contains('P4-S20'), 'Savings account transaction controls', undefined, undefined, fixture.savingsNumber);
  add('P4-S21', 'Lending scheme builder', 'maker', lending, '#customer-lending-schemes-title', 'Secured lending terms and scheme builder', termTab);
  add('P4-S22', 'Collateral registry and valuation', 'maker', lending, heading(n.collateralAppraisalTitle), 'Collateral valuation and custody register', custodyTab);
  add('P4-S23', 'Loan application and quote', 'maker', lending, '[role="dialog"]', 'Secured loan quotation', [{ button: n.customerLoanQuoteTitle }]);
  add('P4-S24', 'Sanction and disbursement', 'checker', lending, '#customer-sanction-loan-title', 'Independent sanction and funding workspace', [{ tab: n.customerSanctionLoanTitle }]);
  add('P4-S25', 'Loan Account 360', 'viewer', `${profile}&memberTab=loans`, 'main .member-records', 'Member 360 loan entry and account statements', undefined, 'DEMO-LN-001');
  add('P4-S26', 'Repayment and foreclosure', 'checker', lending, contains(n.foreclosureQuoteAction), 'Loan foreclosure quote and settlement controls', custodyTab);
  add('P4-S27', 'Custody, release and recoveries', 'checker', lending, 'main table', 'Collateral custody register and release controls', custodyTab, 'GOLD-CAPTURE-001');
  add('P4-S28', 'Reports and handoff', 'viewer', `${deposits}?tab=reports`, 'main h2', 'Deposit registers and migration reports');

  const p5 = (tab: string) => `${setup}?phase=5&tab=${tab}`;
  add('P5-S01', 'Company readiness', 'checker', p5('readiness'), contains('Authoritative 13-Gate'), 'Operation readiness and dependencies');
  add('P5-S02', 'Evidence and dependency manifest', 'checker', p5('evidence'), '[data-phase5-hydrated="1"]', 'Release evidence and hosted parity');
  add('P5-S03', 'Blocker and exception queue', 'checker', p5('blockers'), '[data-phase5-hydrated="1"]', 'Operational blocker queue');
  add('P5-S04', 'Release decision', 'checker', p5('release'), '[data-phase5-hydrated="1"]', 'Independent release gate with production locked', undefined, 'CAPTURE-LOCAL-UAT');
  add('P5-S05', 'UAT execution tracker', 'checker', p5('uat'), contains('Append-Only UAT Evidence Register'), 'Append-only UAT evidence', undefined, 'P5-14-AC15A');
  add('P5-S06', 'Sandbox scenario console', 'maker', NIDHI_CUSTOMER_SANDBOX_PATH, heading(n.sbxScenarioConfigTitle), 'Synthetic scenario setup');
  add('P5-S07', 'Payment lifecycle and reconciliation', 'checker', NIDHI_CUSTOMER_SANDBOX_PATH, heading('Virtual Payment Intents & Webhooks'), 'Payment intent and callback evidence', [{ tab: 'Gateway · Webhooks · Virtual Bank' }], 'PENDING_RECONCILIATION');
  add('P5-S08', 'Operational home and tasks', 'maker', NIDHI_CUSTOMER_APP_PATH, 'main h1', 'Role-scoped operational dashboard');
  add('P5-S09', 'Member 360 profile', 'maker', profile, 'main h1', 'Approved member, KYC and service eligibility', undefined, fixture.memberNumber);
  add('P5-S10', 'Member application review', 'checker', `${NIDHI_CUSTOMER_MEMBERS_PATH}?view=review&caseId=${fixture.reviewCaseId ?? ''}`, 'main h1', 'KYC application awaiting independent review', undefined, 'Synthetic KYC Review');
  add('P5-S11', 'Shares and certificate', 'viewer', NIDHI_CUSTOMER_SHARES_PATH, 'section[aria-labelledby="customer-share-certs-title"]', 'Issued share certificates', [{ tab: n.customerCertificateLabel }]);
  add('P5-S12', 'Deposit opening and settlement', 'checker', fd, contains(fixture.fundingDepositNumber), 'Approved deposit awaiting funding', account(fixture.fundingDepositNumber), 'funding_pending');
  add('P5-S13', 'Deposit servicing', 'maker', rd, contains(fixture.rdNumber), 'Posted recurring deposit and servicing controls', account(fixture.rdNumber));
  add('P5-S14', 'Savings servicing', 'checker', sav, contains('P4-S19'), 'Savings account and servicing controls', undefined, undefined, fixture.savingsNumber);
  add('P5-S15', 'Loan and custody', 'checker', lending, 'main table', 'Collateral custody register', custodyTab, 'GOLD-CAPTURE-001');
  add('P5-S16', 'Collections and receipts', 'teller', NIDHI_CUSTOMER_COLLECTIONS_PATH, '#customer-receipts-title', 'Scoped receipt register');
  add('P5-S17', 'Teller and vault', 'teller', NIDHI_CUSTOMER_TELLER_PATH, '#customer-teller-session-title', 'Open assigned teller session');
  add('P5-S18', 'Bank statement matching', 'checker', `${setup}?phase=2&tab=sec06&screen=P2-S11`, '[data-testid="screen-p2-s11"]', 'Statement and matching review');
  add('P5-S19', 'Accrual and maturity batches', 'checker', payout, heading(d.accrualBatchTitle), 'Accrual batch preview and payout operations');
  add('P5-S20', 'Recovery and claims', 'checker', NIDHI_CUSTOMER_COMPLIANCE_PATH, heading(n.recoveryAndExportsTab), 'Recovery register and loan classification', [{ tab: n.reportCatalogue }], 'DEMO-LN-001');
  add('P5-S21', 'Ledger and voucher', 'checker', NIDHI_CUSTOMER_ACCOUNTING_PATH, '#customer-trial-balance-title', 'Posted and balanced general ledger');
  add('P5-S22', 'Day-end readiness and close', 'checker', NIDHI_CUSTOMER_TELLER_PATH, '#customer-day-close-preview-title', 'Independent day-end cash count preview');
  add('P5-S23', 'Reports and statements', 'viewer', NIDHI_CUSTOMER_COMPLIANCE_PATH, '#customer-report-catalogue-title', 'Read-only scoped reports', [{ tab: n.reportCatalogue }]);
  add('P5-S24', 'Audit and support', 'checker', p5('support'), heading(n.ph5SupportIntentsTitle), 'Audit and unresolved payment triage', undefined, 'PENDING_RECONCILIATION');

  return screens;
}
