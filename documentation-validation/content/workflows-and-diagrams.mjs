// 16 Interactive Guided Walkthroughs (Training Simulations) & 13 Inline SVG Business Process Diagrams
// Strictly offline-compatible (pure inline SVGs + local annotated/original screenshots).

export const WALKTHROUGHS = [
  {
    id: 'wt-org-setup',
    title: '1. Organisation Setup (Phase 1 Legal Entity & Statutory Baseline)',
    roles: 'Organisation Admin, Maker, Checker, Compliance Officer',
    steps: [
      { title: 'Open Company Setup Hub', shotKey: 'setup_p1', highlight: 'Sidebar → Company Setup → Phase 1', instruction: 'Navigate to Company Setup and select Phase 1 to view sections 01 through 04.', outcome: 'Overview shows current legal entity, regulatory source, financial NOF, and reserve status.' },
      { title: 'Draft Legal Entity Profile', shotKey: 'p1_legal', highlight: 'Section 01 → Legal Entity Wizard', instruction: 'Enter registered name, CIN/identifier, incorporation date, registered office address, fiscal year, and attach supporting documents.', outcome: 'Draft is saved safely without changing any previously approved snapshot.' },
      { title: 'Review NOF & Deposit Ceiling', shotKey: 'p1_nof', highlight: 'Section 03 → Financial & NOF Inputs', instruction: 'Record paid-up equity, free reserves, and regulatory deductions as audited by your CA.', outcome: 'System calculates Net Owned Funds (NOF), 20× deposit ceiling, and headroom automatically.' },
      { title: 'Checker Approval & Readiness', shotKey: 'p1_review', highlight: 'Approve / Return Controls', instruction: 'An independent Checker opens the submitted revision, inspects differences and evidence, records notes, and approves.', outcome: 'Approved snapshot becomes read-only and Phase 1 readiness status updates.' },
    ],
  },
  {
    id: 'wt-branch-setup',
    title: '2. Branch Setup & Operating Limits (Phase 2)',
    roles: 'Organisation Admin, Branch Manager, Checker',
    steps: [
      { title: 'Open Phase 2 Setup', shotKey: 'setup_p2', highlight: 'Sidebar → Company Setup → Phase 2', instruction: 'Open Phase 2 to manage branches, staff authorities, house banks, and share policy.', outcome: 'Section 05–07 cards display live completion status.' },
      { title: 'Register New Branch', shotKey: 'p2_branch', highlight: 'Section 05 → Branch Register', instruction: 'Add branch code, name, address, eligibility evidence, and opening status in the modal dialog.', outcome: 'Branch is saved in Draft/Pending state awaiting verification.' },
      { title: 'Configure Branch Limits', shotKey: 'p2_limits', highlight: 'Branch Approval Limits Modal', instruction: 'Set maker/checker approval thresholds and cash handling limits per branch.', outcome: 'Server enforces limits on every deposit, loan, and cash transaction.' },
      { title: 'Independent Approval', shotKey: 'p2_checker', highlight: 'Checker Review Panel', instruction: 'Checker reviews branch eligibility and limits memorandum and approves.', outcome: 'Branch becomes eligible for operational assignment.' },
    ],
  },
  {
    id: 'wt-user-setup',
    title: '3. Staff User Provisioning & Authority Grants',
    roles: 'Organisation Admin, Checker',
    steps: [
      { title: 'Open Staff Directory', shotKey: 'staff', highlight: 'Sidebar → Management → Staff', instruction: 'Navigate to Staff management to view active employees and their assigned roles.', outcome: 'Human-readable usernames, branches, and current authority badges are listed.' },
      { title: 'Create / Invite Staff User', shotKey: 'p2_staff', highlight: 'Add Staff Modal', instruction: 'Provide name, email/username, base role (admin/agent), and assigned branch.', outcome: 'Staff account is provisioned with least-privilege default access.' },
      { title: 'Grant Maker / Checker / Teller Authority', shotKey: 'p2_authority', highlight: 'Financial Authority Assignment', instruction: 'Assign explicit authority role, branch scope, and mandatory justification reason.', outcome: 'Only authorized users can prepare, review, or operate cash drawers.' },
    ],
  },
  {
    id: 'wt-member-onboarding',
    title: '4. Member Registration, KYC & Approval',
    roles: 'Maker, Checker, Compliance Officer',
    steps: [
      { title: 'Open Members Directory', shotKey: 'members', highlight: 'Sidebar → Main → Members', instruction: 'Search first to prevent duplicate records before starting a new member application.', outcome: 'Existing member list is displayed with current status.' },
      { title: 'Enter Personal & Nominee Details', shotKey: 'mem_personal', highlight: 'Onboarding Wizard → Personal Info', instruction: 'Capture full legal name, date of birth, address, contact, bank details, and nominee details.', outcome: 'Mandatory fields and minimum age rules are validated immediately.' },
      { title: 'Upload KYC Documents', shotKey: 'mem_doc', highlight: 'Documents Step', instruction: 'Attach valid identity and address proof files in supported formats.', outcome: 'Documents link to the pending member record for Checker inspection.' },
      { title: 'Submit for Screening & Review', shotKey: 'mem_submit', highlight: 'Submit Application Button', instruction: 'Confirm duplicate screening check passes and submit to the Checker queue.', outcome: 'Application moves to Pending Approval; Maker cannot self-approve.' },
      { title: 'Checker Evidence Inspection & Admission', shotKey: 'mem_approve', highlight: 'Checker Review → Approve', instruction: 'Checker verifies documents and identity details, enters review notes, and approves admission.', outcome: 'Member becomes Active and receives an official member code.' },
    ],
  },
  {
    id: 'wt-share-allocation',
    title: '5. Share Purchase & Allotment',
    roles: 'Maker, Checker, Accountant',
    steps: [
      { title: 'Open Share Capital Module', shotKey: 'shares', highlight: 'Sidebar → Main → Share Capital', instruction: 'Select Share Capital to view member share holdings, policy rules, and certificates.', outcome: 'Active share class face value and minimum holding rules are visible.' },
      { title: 'Prepare Share Purchase Request', shotKey: 'p2_shares', highlight: 'New Share Allotment Form', instruction: 'Select the approved member, enter quantity of shares (whole numbers), and payment mode.', outcome: 'System calculates total subscription amount (quantity × face value).' },
      { title: 'Approve Allotment & Issue Certificate', shotKey: 'approvals_checker', highlight: 'Approvals Queue → Approve', instruction: 'Checker approves the share allotment after verifying receipt of funds.', outcome: 'Share certificate is generated and Equity Share Capital ledger updates.' },
    ],
  },
  {
    id: 'wt-savings-opening',
    title: '6. Savings Account Opening & First Deposit',
    roles: 'Maker, Checker, Teller',
    steps: [
      { title: 'Open Deposits Module', shotKey: 'deposits', highlight: 'Sidebar → Main → Deposits', instruction: 'Choose the Savings tab inside Deposits to manage member savings accounts.', outcome: 'Existing savings accounts and scheme summaries appear.' },
      { title: 'Check Member Eligibility', shotKey: 'dep_eligible', highlight: 'Member Eligibility Panel', instruction: 'Select the active member and confirm KYC and minimum share requirements are satisfied.', outcome: 'System displays Eligible badge or lists blocking reasons.' },
      { title: 'Open Account & Post Initial Deposit', shotKey: 'savings_panel', highlight: 'Open Savings Account Modal', instruction: 'Pick the approved savings scheme, enter opening deposit meeting the minimum balance, and submit.', outcome: 'Account opens upon verification and generates a deposit receipt.' },
    ],
  },
  {
    id: 'wt-fd-opening',
    title: '7. Fixed Deposit (FD) Account Opening',
    roles: 'Maker, Checker, Teller',
    steps: [
      { title: 'Open FD Scheme Catalogue', shotKey: 'dep_catalogue', highlight: 'Deposits → Schemes Catalogue', instruction: 'Confirm the active approved Fixed Deposit scheme, tenure range, and interest rate.', outcome: 'Only Checker-approved scheme versions appear for new openings.' },
      { title: 'Enter FD Amount & Nominee', shotKey: 'fd_wizard', highlight: 'Open Deposit Wizard', instruction: 'Select member, principal amount, tenure, payout frequency (monthly or cumulative), and nominee.', outcome: 'Server displays calculated expected maturity amount (DEMO figures in sandbox).' },
      { title: 'Checker Review & Funding', shotKey: 'fd_submitted', highlight: 'Approvals / Checker Review', instruction: 'Checker inspects the submitted FD parameters and approves once funds are confirmed.', outcome: 'FD moves from Submitted to Active and posts liability ledger entry.' },
      { title: 'Issue Fixed Deposit Certificate', shotKey: 'fd_active', highlight: 'Deposit Certificate View', instruction: 'Open the Active FD account to inspect or print the official deposit certificate.', outcome: 'Certificate shows principal, rate, maturity date, and demo watermark if in sandbox.' },
    ],
  },
  {
    id: 'wt-rd-opening',
    title: '8. Recurring Deposit (RD) Opening & Instalment Posting',
    roles: 'Maker, Checker, Collection Agent, Teller',
    steps: [
      { title: 'Open RD Account Workspace', shotKey: 'rd_account', highlight: 'Deposits → Recurring Deposit', instruction: 'Select an active RD account (or open a new RD using the deposit wizard).', outcome: 'Schedule displays paid, due, upcoming, and overdue instalments.' },
      { title: 'Collect & Post Monthly Instalment', shotKey: 'collections', highlight: 'Post Instalment / Collection', instruction: 'Record instalment amount, payment mode, and receipt reference.', outcome: 'Arrears update and a numbered payment receipt is generated.' },
      { title: 'Review Maturity & Closure', shotKey: 'fd_closure', highlight: 'Maturity / Closure Panel', instruction: 'At maturity or premature request, review server-computed interest and applicable deductions.', outcome: 'Closure request routes through Checker approval before payout.' },
    ],
  },
  {
    id: 'wt-loan-disbursement',
    title: '9. Loan Application, Sanction & Disbursement',
    roles: 'Maker, Checker, Branch Manager',
    steps: [
      { title: 'Open Lending Workspace', shotKey: 'lending', highlight: 'Sidebar → Main → Lending', instruction: 'Navigate to Lending to view loan products, applications, and active loan books.', outcome: 'Available approved secured loan schemes are displayed.' },
      { title: 'Prepare Application & Quotation', shotKey: 'p4_lending', highlight: 'New Loan Application', instruction: 'Select eligible member, loan scheme, requested amount, tenure, and linked collateral.', outcome: 'System generates an independent repayment schedule quote.' },
      { title: 'Checker Approval & Sanction', shotKey: 'approvals_checker', highlight: 'Approvals Queue → Review', instruction: 'Checker verifies member eligibility, LTV ratio, and documentation, then approves sanction.', outcome: 'Loan moves to Sanctioned state with immutable approval reference.' },
      { title: 'Disbursement Posting', shotKey: 'p4_approved', highlight: 'Disburse Loan Action', instruction: 'Confirm disbursement mode (bank/cash in sandbox) and execute once sanctioned.', outcome: 'Loan activates, schedule locks, and double-entry disbursement posts to ledger.' },
    ],
  },
  {
    id: 'wt-loan-repayment',
    title: '10. Loan Repayment to Full Closure',
    roles: 'Teller, Collection Agent, Checker, Accountant',
    steps: [
      { title: 'Identify Outstanding Dues', shotKey: 'collections', highlight: 'Collections → Loan Lookup', instruction: 'Search the borrower by name or loan code to see penalties, interest, and principal due.', outcome: 'Clear breakdown prevents under- or over-posting.' },
      { title: 'Post Repayment', shotKey: 'lending', highlight: 'Post Repayment Form', instruction: 'Enter amount received and payment mode; review allocation order (Penalty → Interest → Principal).', outcome: 'Balanced ledger entries post and receipt reference is assigned.' },
      { title: 'Verify Zero Balance & Close Loan', shotKey: 'accounting', highlight: 'Loan Closure & Statement', instruction: 'When total dues equal ₹0.00, initiate closure and verify final loan statement.', outcome: 'Loan status becomes Closed; collateral becomes eligible for release.' },
    ],
  },
  {
    id: 'wt-collateral-release',
    title: '11. Collateral Valuation, Custody & Release',
    roles: 'Maker, Checker, Compliance Officer',
    steps: [
      { title: 'Register & Value Collateral', shotKey: 'p5_valuation', highlight: 'Lending → Collateral Valuation', instruction: 'Record item description, gross/net weight or valuation basis, and appraised value.', outcome: 'Maximum eligible loan amount is calculated from approved LTV ratio.' },
      { title: 'Record Dual-Control Custody', shotKey: 'p5_custody', highlight: 'Custody Verification (Checker)', instruction: 'Independent Checker verifies physical custody packet/vault reference and approves.', outcome: 'Collateral status moves to Under Custody / Pledged.' },
      { title: 'Release Upon Loan Closure', shotKey: 'approvals_checker', highlight: 'Release Approval Request', instruction: 'After the linked loan is fully repaid and closed, submit and approve collateral release.', outcome: 'Collateral status updates to Released with signed acknowledgement.' },
    ],
  },
  {
    id: 'wt-overdue-disposal',
    title: '12. Overdue Secured Loan Disposal Workflow',
    roles: 'Maker, Branch Manager, Checker, Compliance Officer',
    steps: [
      { title: 'Identify Overdue Account', shotKey: 'lending', highlight: 'Overdue / NPA Monitor', instruction: 'Review loans past due threshold and confirm required notices have been issued.', outcome: 'Account eligibility for disposal review is documented.' },
      { title: 'Submit Disposal Proposal', shotKey: 'approvals_maker', highlight: 'Maker Submission', instruction: 'Enter auction/disposal valuation, notices evidence, and proposed settlement summary.', outcome: 'Proposal enters Checker review queue; Maker cannot approve.' },
      { title: 'Checker Approval & Proceeds Settlement', shotKey: 'approvals_checker', highlight: 'Checker Review', instruction: 'Checker verifies notice compliance, approves disposal, and system allocates proceeds to dues.', outcome: 'Surplus is flagged payable to member; shortfall remains tracked as receivable.' },
      { title: 'Reconcile Statement & Ledger', shotKey: 'accounting', highlight: 'General Ledger & Loan Statement', instruction: 'Verify final loan status, collateral status (Disposed), and journal entries.', outcome: 'Complete auditable disposal trail is preserved.' },
    ],
  },
  {
    id: 'wt-collection-receipt',
    title: '13. Field Collection & Receipt Generation',
    roles: 'Collection Agent, Teller, Checker',
    steps: [
      { title: 'Open Collections Module', shotKey: 'collections', highlight: 'Sidebar → Main → Collections', instruction: 'Review assigned member accounts and today’s pending dues.', outcome: 'List filters clearly by branch and collection status.' },
      { title: 'Record Cash / Cheque / Digital Receipt', shotKey: 'teller_cheque_modal', highlight: 'Collect Payment Form', instruction: 'Enter exact amount received, select payment mode, and submit once.', outcome: 'Single unique receipt number generated (duplicate clicks cannot double-post).' },
      { title: 'Daily Handover & Reconciliation', shotKey: 'teller_movements', highlight: 'Cash Transfer / Handover', instruction: 'Hand over collected cash/cheques to the Teller counter and reconcile totals.', outcome: 'Collection totals match teller receipt book.' },
    ],
  },
  {
    id: 'wt-cheque-clearing',
    title: '14. Cheque Registration, Clearing & Bounce Handling',
    roles: 'Teller, Maker, Checker, Accountant',
    steps: [
      { title: 'Receive & Register Cheque', shotKey: 'teller_cheques', highlight: 'Teller → Cheques Tab', instruction: 'Log cheque number, bank, date, drawer, and amount via Receive Cheque modal.', outcome: 'Cheque enters Pending/Received status; member balance does NOT credit prematurely.' },
      { title: 'Deposit & Clear Cheque', shotKey: 'teller_cheque_done', highlight: 'Clearing Action', instruction: 'Once bank confirms clearance, mark cleared with clearing date (Checker approves).', outcome: 'Bank book and member account update once in a balanced journal entry.' },
      { title: 'Handle Bounce / Rejection (If Applicable)', shotKey: 'approvals_checker', highlight: 'Bounce / Reversal Option', instruction: 'If returned unpaid, record bounce reason and reversal approval rather than deleting.', outcome: 'Original record stays visible; linked dues reopen for follow-up.' },
    ],
  },
  {
    id: 'wt-teller-dayend',
    title: '15. Teller Drawer Opening to Day-End Closing',
    roles: 'Teller, Checker, Branch Manager',
    steps: [
      { title: 'Open Cash Drawer Session', shotKey: 'teller_open', highlight: 'Teller → Open Session Modal', instruction: 'Verify business date and confirm physical opening cash matches system opening balance.', outcome: 'Teller session becomes Open for cash receipts and payments.' },
      { title: 'Execute Counter Movements', shotKey: 'teller_movements', highlight: 'Movements Tab', instruction: 'Record deposits, withdrawals, transfers, and vault handovers with clear narration.', outcome: 'Running expected cash balance updates live.' },
      { title: 'Count Cash & Close Session', shotKey: 'teller_checker', highlight: 'Close Session → Checker Sign-off', instruction: 'Enter physical closing cash count, explain any shortage or excess, and submit to Checker.', outcome: 'Day-end snapshot locks upon Checker approval; reopening requires authorization.' },
    ],
  },
  {
    id: 'wt-financial-recon',
    title: '16. Financial Reconciliation & Trial Balance Verification',
    roles: 'Accountant, Checker, Auditor',
    steps: [
      { title: 'Open Accounting Workspace', shotKey: 'accounting', highlight: 'Sidebar → Insights → Accounting', instruction: 'Select branch and reporting date to inspect ledger summary and registers.', outcome: 'Trial balance displays total Debits and Credits side-by-side.' },
      { title: 'Verify Subledger & Bank Matching', shotKey: 'p2_bank_recon', highlight: 'Bank & Subledger Panels', instruction: 'Compare house bank statement totals against cash/bank book and member/loan/deposit subledgers.', outcome: 'Any unreconciled difference is flagged for investigation.' },
      { title: 'Generate Compliance Snapshot', shotKey: 'compliance', highlight: 'Sidebar → Insights → Compliance', instruction: 'Load as-of-date compliance report (Company view requires authorized Checker superadmin).', outcome: 'Snapshot records NOF, reserve status, and exportable audit trail.' },
    ],
  },
];

// Helper to build crisp, clean inline SVG workflow diagrams (100% offline, theme-neutral)
function svgWrap(title, subtitle, height, inner) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 880 ${height}" role="img" aria-label="${title}">
  <rect width="880" height="${height}" rx="12" fill="#f8f7fc" stroke="#d8c8fb" stroke-width="1.5"/>
  <rect width="880" height="44" rx="12" fill="#4c1d95"/>
  <rect y="32" width="880" height="12" fill="#4c1d95"/>
  <text x="20" y="27" font-family="Segoe UI, Arial, sans-serif" font-size="14" font-weight="700" fill="#ffffff">${title}</text>
  <text x="860" y="27" font-family="Segoe UI, Arial, sans-serif" font-size="11" fill="#e9d5ff" text-anchor="end">${subtitle}</text>
  ${inner}
  <defs>
    <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 0 L 10 5 L 0 10 z" fill="#6d28d9"/>
    </marker>
    <marker id="arrRed" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 0 L 10 5 L 0 10 z" fill="#b91c1c"/>
    </marker>
  </defs>
</svg>`;
}

function box(x, y, w, h, label, sub, fill = '#ffffff', stroke = '#6d28d9', txt = '#1c1930') {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>
  <text x="${x + w / 2}" y="${y + (sub ? 22 : h / 2 + 4)}" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="700" fill="${txt}" text-anchor="middle">${label}</text>
  ${sub ? `<text x="${x + w / 2}" y="${y + 39}" font-family="Segoe UI, Arial, sans-serif" font-size="10.5" fill="#4e4a66" text-anchor="middle">${sub}</text>` : ''}`;
}

function line(x1, y1, x2, y2, red = false) {
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${red ? '#b91c1c' : '#6d28d9'}" stroke-width="1.8" marker-end="url(#${red ? 'arrRed' : 'arr'})"/>`;
}

function swimlane(y, h, label, bg) {
  return `<rect x="14" y="${y}" width="852" height="${h}" rx="6" fill="${bg}" stroke="#e2deee" stroke-width="1"/>
  <text x="26" y="${y + h / 2 + 4}" font-family="Segoe UI, Arial, sans-serif" font-size="11" font-weight="700" fill="#4c1d95">${label}</text>
  <line x1="112" y1="${y}" x2="112" y2="${y + h}" stroke="#d8c8fb" stroke-width="1"/>`;
}

export const PROCESS_DIAGRAMS = [
  {
    id: 'diag-member',
    title: '1. Member Lifecycle (Swimlane)',
    caption: 'End-to-end member onboarding from application draft through Maker-Checker approval to active status or exit.',
    svg: svgWrap('Member Lifecycle', 'Maker → Checker → Member Status', 250,
      swimlane(58, 56, 'MAKER', '#ffffff') +
      swimlane(122, 56, 'CHECKER', '#f3eeff') +
      swimlane(186, 50, 'STATUS', '#ecfdf5') +
      box(130, 66, 150, 40, 'Draft Application', 'Personal + Nominee') +
      line(280, 86, 310, 86) +
      box(310, 66, 150, 40, 'Upload KYC Docs', 'ID + Address Proof') +
      line(460, 86, 490, 86) +
      box(490, 66, 150, 40, 'Duplicate Screen', 'Submit for Review') +
      line(565, 106, 565, 130) +
      box(490, 130, 150, 40, 'Review Evidence', 'Verify Identity', '#ffffff', '#4c1d95') +
      line(490, 150, 390, 150, true) +
      box(230, 130, 160, 40, 'Return w/ Reason', 'Fix & Resubmit', '#fef2f2', '#b91c1c', '#b91c1c') +
      line(310, 130, 310, 106, true) +
      line(640, 150, 680, 150) +
      box(680, 130, 165, 40, 'Approve Admission', 'Distinct Checker', '#ecfdf5', '#047857', '#047857') +
      line(762, 170, 762, 193) +
      box(130, 193, 210, 36, 'Pending Approval', '', '#fffbeb', '#b45309', '#b45309') +
      box(390, 193, 200, 36, 'Returned (Editable)', '', '#fef2f2', '#b91c1c', '#b91c1c') +
      box(640, 193, 210, 36, 'Active Member / Exit', '', '#ecfdf5', '#047857', '#047857')),
  },
  {
    id: 'diag-shares',
    title: '2. Share Capital Lifecycle',
    caption: 'Share subscription, approval, certificate issuance, transfer, surrender, and redemption.',
    svg: svgWrap('Share Capital Lifecycle', 'Equity Governance Flow', 180,
      box(24, 72, 128, 52, '1. Eligible', 'Active Member') + line(152, 98, 176, 98) +
      box(176, 72, 138, 52, '2. Subscribe', 'Qty × Face Value') + line(314, 98, 338, 98) +
      box(338, 72, 140, 52, '3. Approve', 'Checker Sign-off', '#f3eeff') + line(478, 98, 502, 98) +
      box(502, 72, 150, 52, '4. Certificate', 'Folio & Ledger Post', '#ecfdf5', '#047857') + line(652, 98, 676, 98) +
      box(676, 72, 180, 52, '5. Transfer / Exit', 'Surrender / Redeem', '#fffbeb', '#b45309')),
  },
  {
    id: 'diag-savings',
    title: '3. Savings Account Lifecycle',
    caption: 'Opening, deposit, balance-checked withdrawal, statement generation, and closure.',
    svg: svgWrap('Savings Account Lifecycle', 'Deposit Counter Flow', 180,
      box(24, 72, 142, 52, '1. Open Account', 'Min Balance Check') + line(166, 98, 196, 98) +
      box(196, 72, 142, 52, '2. Deposits', 'Cash / Bank Credit') + line(338, 98, 368, 98) +
      box(368, 72, 148, 52, '3. Withdrawals', 'Limit & Balance OK') + line(516, 98, 546, 98) +
      box(546, 72, 142, 52, '4. Statements', 'Interest & History', '#eef7fd', '#0369a1') + line(688, 98, 718, 98) +
      box(718, 72, 138, 52, '5. Closure', 'Approved Payout', '#ecfdf5', '#047857')),
  },
  {
    id: 'diag-fd',
    title: '4. Fixed Deposit (FD) Lifecycle',
    caption: 'FD quote, submission, Checker approval, certificate issuance, maturity or premature closure.',
    svg: svgWrap('Fixed Deposit Lifecycle', 'Rule 13(6) Compliant Flow', 210,
      box(24, 64, 130, 50, '1. Quote & Open', 'Select Scheme') + line(154, 89, 180, 89) +
      box(180, 64, 136, 50, '2. Submit FD', 'Fund Verification', '#fffbeb', '#b45309') + line(316, 89, 342, 89) +
      box(342, 64, 136, 50, '3. Active FD', 'Certificate Issued', '#ecfdf5', '#047857') + line(478, 89, 504, 89) +
      box(504, 64, 152, 50, '4. Interest Accrual', 'Monthly / Cumulative', '#eef7fd', '#0369a1') + line(656, 89, 682, 89) +
      box(682, 64, 174, 50, '5. Maturity Payout', 'Renew or Close', '#ecfdf5', '#047857') +
      line(410, 114, 410, 138, true) +
      box(290, 138, 290, 48, 'Premature Closure (<3m Blocked)', '3-6m: 0% · >6m: Slab − 2%', '#fef2f2', '#b91c1c', '#b91c1c')),
  },
  {
    id: 'diag-rd',
    title: '5. Recurring Deposit (RD) Lifecycle',
    caption: 'Regular instalment schedule, arrears ageing for missed/late instalments, and maturity payout.',
    svg: svgWrap('Recurring Deposit Lifecycle', 'Instalment & Arrears Flow', 200,
      box(24, 62, 136, 50, '1. Open RD', 'Monthly Plan') + line(160, 87, 188, 87) +
      box(188, 62, 150, 50, '2. Post Instalment', 'Receipt Issued') + line(338, 87, 366, 87) +
      box(366, 62, 152, 50, '3. Interest Accrual', 'Day-Count Basis', '#eef7fd', '#0369a1') + line(518, 87, 546, 87) +
      box(546, 62, 144, 50, '4. Maturity Due', 'Check Arrears') + line(690, 87, 718, 87) +
      box(718, 62, 138, 50, '5. Close / Payout', 'Checker Approved', '#ecfdf5', '#047857') +
      line(263, 112, 263, 136, true) +
      box(160, 136, 300, 44, 'Late / Missed → Arrears Ageing', 'Late fee posted separately if configured', '#fffbeb', '#b45309', '#b45309')),
  },
  {
    id: 'diag-loan',
    title: '6. Secured Loan Lifecycle',
    caption: 'End-to-end loan processing from application and LTV quotation through disbursement, repayment, and closure.',
    svg: svgWrap('Loan Lifecycle', 'Application → Disbursement → Closure', 210,
      box(20, 62, 120, 50, '1. Apply', 'Member + Quote') + line(140, 87, 162, 87) +
      box(162, 62, 126, 50, '2. LTV Check', 'Link Collateral') + line(288, 87, 310, 87) +
      box(310, 62, 126, 50, '3. Sanction', 'Checker Approve', '#f3eeff') + line(436, 87, 458, 87) +
      box(458, 62, 126, 50, '4. Disburse', 'Schedule Locked', '#eef7fd', '#0369a1') + line(584, 87, 606, 87) +
      box(606, 62, 126, 50, '5. Repayments', 'Fee→Int→Prin') + line(732, 87, 754, 87) +
      box(754, 62, 108, 50, '6. Closed', 'Release Pledge', '#ecfdf5', '#047857') +
      line(669, 112, 669, 138, true) +
      box(500, 138, 340, 44, 'Overdue / Foreclosure / Reversal Path', 'Requires authorized Checker approval & audit trail', '#fef2f2', '#b91c1c', '#b91c1c')),
  },
  {
    id: 'diag-collateral',
    title: '7. Collateral Lifecycle',
    caption: 'Dual-control pledge custody from registration and valuation through release or overdue disposal.',
    svg: svgWrap('Collateral & Custody Lifecycle', 'Maker-Checker Vault Control', 200,
      box(24, 60, 146, 50, '1. Register Asset', 'Details & Photos') + line(170, 85, 198, 85) +
      box(198, 60, 146, 50, '2. Valuation', 'Appraised Value') + line(344, 85, 372, 85) +
      box(372, 60, 154, 50, '3. Custody Lock', 'Checker Verified', '#f3eeff') + line(526, 85, 554, 85) +
      box(554, 60, 140, 50, '4. Linked Loan', 'LTV Monitored', '#eef7fd', '#0369a1') + line(694, 85, 722, 85) +
      box(722, 60, 134, 50, '5a. Released', 'Loan Closed', '#ecfdf5', '#047857') +
      line(624, 110, 624, 138, true) +
      box(470, 138, 386, 42, '5b. Overdue Disposal → Surplus/Shortfall Settlement', 'Notice + Maker Submit + Checker Approve', '#fef2f2', '#b91c1c', '#b91c1c')),
  },
  {
    id: 'diag-collections',
    title: '8. Collections Lifecycle',
    caption: 'Assignment, field or counter collection, receipt generation, handover, and reconciliation.',
    svg: svgWrap('Collections Lifecycle', 'Agent → Teller → Accountant', 180,
      box(24, 70, 140, 52, '1. Assign', 'Route / Members') + line(164, 96, 192, 96) +
      box(192, 70, 150, 52, '2. Collect', 'Cash / Chq / Digital') + line(342, 96, 370, 96) +
      box(370, 70, 150, 52, '3. Receipt', 'Unique Ref No.', '#eef7fd', '#0369a1') + line(520, 96, 548, 96) +
      box(548, 70, 144, 52, '4. Handover', 'To Teller Drawer', '#fffbeb', '#b45309') + line(692, 96, 720, 96) +
      box(720, 70, 136, 52, '5. Reconcile', 'Match Daybook', '#ecfdf5', '#047857')),
  },
  {
    id: 'diag-cheque',
    title: '9. Cheque Lifecycle',
    caption: 'Member balances update strictly after confirmed clearing — never upon cheque receipt.',
    svg: svgWrap('Cheque Lifecycle', 'No Credit Until Cleared', 200,
      box(24, 62, 150, 50, '1. Register Cheque', 'Cheque No + Bank') + line(174, 87, 206, 87) +
      box(206, 62, 160, 50, '2. Pending Deposit', 'No Balance Credit', '#fffbeb', '#b45309') + line(366, 87, 398, 87) +
      box(398, 62, 166, 50, '3. Clearing Decision', 'Bank Confirmation', '#f3eeff') + line(564, 87, 600, 87) +
      box(600, 62, 256, 50, '4a. Cleared → Ledger Posted Once', 'Bank Book & Member Updated', '#ecfdf5', '#047857') +
      line(481, 112, 481, 138, true) +
      box(360, 138, 360, 44, '4b. Bounced / Rejected / Cancelled', 'Reason logged; dues reopen; no silent delete', '#fef2f2', '#b91c1c', '#b91c1c')),
  },
  {
    id: 'diag-maker-checker',
    title: '10. Maker-Checker Approval Flow (Swimlane)',
    caption: 'Segregation of duties ensures no single user can both prepare and approve a financial record.',
    svg: svgWrap('Maker-Checker Approval Flow', 'Segregation of Duties Enforced', 220,
      swimlane(58, 70, 'MAKER', '#ffffff') +
      swimlane(136, 70, 'CHECKER', '#f3eeff') +
      box(130, 72, 156, 42, 'Prepare Record', 'Draft Saved') + line(286, 93, 326, 93) +
      box(326, 72, 156, 42, 'Attach Evidence', 'Submit Task') +
      line(404, 114, 404, 150) +
      box(326, 150, 156, 42, 'Review Diff', 'Independent User', '#ffffff', '#4c1d95') +
      line(482, 171, 528, 171) +
      box(528, 150, 146, 42, 'Approve', 'Immutable Lock', '#ecfdf5', '#047857', '#047857') +
      line(674, 171, 710, 171) +
      box(710, 150, 142, 42, 'Post / Activate', 'Audit Logged', '#eef7fd', '#0369a1') +
      line(326, 171, 208, 171, true) +
      box(130, 150, 156, 42, 'Return w/ Reason', 'Maker Corrects', '#fef2f2', '#b91c1c', '#b91c1c') +
      line(208, 150, 208, 114, true)),
  },
  {
    id: 'diag-transaction',
    title: '11. Financial Transaction Lifecycle',
    caption: 'Idempotent double-entry posting guarantees balanced debits and credits with exactly-once execution.',
    svg: svgWrap('Financial Transaction Lifecycle', 'Atomic & Double-Entry', 180,
      box(24, 70, 136, 52, '1. Initiate', 'Unique Request ID') + line(160, 96, 186, 96) +
      box(186, 70, 144, 52, '2. Gate Checks', 'Role / Limit / Date') + line(330, 96, 356, 96) +
      box(356, 70, 154, 52, '3. Atomic Post', 'Dr = Cr Verified', '#eef7fd', '#0369a1') + line(510, 96, 536, 96) +
      box(536, 70, 144, 52, '4. Receipt & GL', 'Immutable Ref', '#ecfdf5', '#047857') + line(680, 96, 706, 96) +
      box(706, 70, 150, 52, '5. Reconcile', 'Trial Balance', '#f3eeff')),
  },
  {
    id: 'diag-reversal',
    title: '12. Transaction Reversal Lifecycle',
    caption: 'Posted entries are never deleted; corrections use balanced counter-entries approved by a Checker.',
    svg: svgWrap('Transaction Reversal Lifecycle', 'Audit-Safe Correction', 180,
      box(24, 70, 150, 52, '1. Error Spotted', 'Original Preserved') + line(174, 96, 202, 96) +
      box(202, 70, 156, 52, '2. Maker Request', 'Reason Mandatory', '#fffbeb', '#b45309') + line(358, 96, 386, 96) +
      box(386, 70, 154, 52, '3. Checker Sign-off', 'No Self-Approval', '#f3eeff') + line(540, 96, 568, 96) +
      box(568, 70, 148, 52, '4. Offset Entry', 'Cr/Dr Flipped', '#fef2f2', '#b91c1c', '#b91c1c') + line(716, 96, 742, 96) +
      box(742, 70, 118, 52, '5. Repost', 'Correct Entry', '#ecfdf5', '#047857')),
  },
  {
    id: 'diag-daily-ops',
    title: '13. Daily Operations Flow',
    caption: 'Standard branch day cycle from opening verification to day-end reconciliation and closing lock.',
    svg: svgWrap('Daily Branch Operations Flow', 'Open → Transact → Reconcile → Lock', 180,
      box(20, 70, 128, 52, 'Morning Open', 'Date + Cash Check') + line(148, 96, 172, 96) +
      box(172, 70, 134, 52, 'Approvals Review', 'Clear Pending') + line(306, 96, 330, 96) +
      box(330, 70, 140, 52, 'Counter & Field', 'Deposits / Loans') + line(470, 96, 494, 96) +
      box(494, 70, 134, 52, 'Cash Count', 'Short / Excess?') + line(628, 96, 652, 96) +
      box(652, 70, 108, 52, 'GL Match', 'Dr = Cr') + line(760, 96, 782, 96) +
      box(782, 70, 82, 52, 'Close', 'Locked', '#ecfdf5', '#047857')),
  },
];
