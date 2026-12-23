import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ORIG_DIR = 'client-documentation/screenshots/original';
const ANNOT_DIR = 'client-documentation/screenshots/annotated';
fs.mkdirSync(ORIG_DIR, { recursive: true });
fs.mkdirSync(ANNOT_DIR, { recursive: true });

const TALL_PAIRS = 'documentation-validation/tall-captures';
const SETUP_LIVE = 'documentation-validation/setup-captures';
const AUDIT_SS = 'qa-verification/nidhicore-full-audit/20261222-3f300b7/15-screenshots';
const P1_SS = 'docs/NidhiCore_Phase1_PRD_User_Stories/evidence/screenshots';
const P2_SS = 'docs/NidhiCore_Phase2_PRD_User_Stories/NidhiCore_Phase2/evidence/screenshots';
const P3_SS = 'docs/NidhiCore_Phase3_PRD_User_Stories/evidence/screenshots';
const P4_SS = 'docs/NidhiCore_Phase4_PRD_User_Stories/evidence/screenshots';
const P5_SS = 'docs/NidhiCore_Phase5_PRD_User_Stories/evidence/screenshots';
const DEP_SS = 'docs/nidhicore-complete-release/evidence/screenshots/deposits-lifecycle';
const MEM_SS = 'docs/nidhicore-complete-release/evidence/screenshots/membership-onboarding';
const WP13_SS = 'docs/NidhiCore_V4/evidence/wp13-customer-modules';
const WP05_SS = 'docs/NidhiCore_V4/evidence/wp05-staff-experience';
const WP25_SS = 'docs/nidhicore-complete-release/evidence/wp25-browser';
const SETUP_P5 = 'docs/setup-examples/legal-entity/screenshots/phase5';
const SETUP_P2 = 'docs/setup-examples/legal-entity/screenshots/phase2';
const TELLER_SS = 'docs/setup-examples/legal-entity/screenshots/teller';

// Format: [key, file, source, route, roleLabel, title, caption, annotations[]]
// Annotations use relative coordinates (0..1) so they scale accurately to any image size:
// { n, x, y, w, h, label }
const CURATED = [
  ['login', '01-staff-login.png', 'documentation-validation/fresh-captures/fresh-staff-login.png', '/nidhi/login', 'All Staff', 'Staff Sign-In Screen', 'Fresh capture: Enter your assigned staff credentials to open the NidhiCore Finance workspace.', [
    { n: 1, x: 0.34, y: 0.30, w: 0.32, h: 0.28, label: 'Enter username & password' },
    { n: 2, x: 0.34, y: 0.60, w: 0.32, h: 0.08, label: 'Click Sign In' },
  ]],
  ['member_login', '02-member-portal-login.png', 'documentation-validation/fresh-captures/fresh-member-portal-login.png', '/nidhi/member/login', 'Member', 'Member Self-Service Portal Login', 'Fresh capture: Separate login portal exclusively for registered active members.', [
    { n: 1, x: 0.33, y: 0.28, w: 0.34, h: 0.36, label: 'Member portal sign-in form' },
  ]],
  ['forgot_password', '03-forgot-password.png', `${AUDIT_SS}/P00_NIDHI_FORGOT_PASSW_SWEEP_TC001_01_UNAUTH_DESKTOP_PASS.png`, '/nidhi/forgot-password', 'All Staff', 'Password Reset Request', 'Request a single-use, time-limited password reset link using your registered email.', [
    { n: 1, x: 0.30, y: 0.26, w: 0.40, h: 0.36, label: 'Registered email & submit' },
  ]],
  ['dashboard', '04-dashboard-superadmin.png', `${AUDIT_SS}/P00_DASHBOARD_SWEEP_TC001_01_SUPERADMIN_DESKTOP_PASS.png`, '/nidhi/app', 'Admin / Owner', 'NidhiCore Workspace Dashboard', 'Primary workspace layout showing sidebar navigation, branch/language/theme controls, and live summary KPIs.', [
    { n: 1, x: 0.01, y: 0.08, w: 0.17, h: 0.78, label: 'Role-derived sidebar menu' },
    { n: 2, x: 0.20, y: 0.02, w: 0.78, h: 0.08, label: 'Branch, language & theme bar' },
    { n: 3, x: 0.20, y: 0.14, w: 0.76, h: 0.32, label: 'Workspace summary & KPIs' },
  ]],
  ['dashboard_mobile', '05-dashboard-mobile.png', `${AUDIT_SS}/P00_DASHBOARD_VP_TC001_01_SUPERADMIN_MOBILE_PASS.png`, '/nidhi/app', 'All Staff', 'Responsive Mobile Layout (390px)', 'Sidebar collapses into a mobile drawer while keeping essential controls accessible.', [
    { n: 1, x: 0.02, y: 0.02, w: 0.96, h: 0.09, label: 'Mobile header & menu button' },
  ]],
  ['profile', '06-user-profile.png', `${WP05_SS}/profile-1440.png`, '/nidhi/app/profile', 'All Staff', 'My Profile & Password', 'Update personal account preferences and manage your own staff password.', [
    { n: 1, x: 0.20, y: 0.14, w: 0.72, h: 0.40, label: 'Profile details & password controls' },
  ]],
  ['company', '07-company-profile.png', `${SETUP_LIVE}/07-company-profile.png`, '/nidhi/app/company', 'Admin / Owner', 'Company & Branches (Admin View)', 'Super Admin view showing Legal Company Profile, Branch directory, and Governance & Limits tabs. (Visible only to Admin/Owner under Company Setup.)', [
    { n: 1, x: 0.20, y: 0.36, w: 0.77, h: 0.10, label: 'Profile, Branch & Limits tabs' },
    { n: 2, x: 0.20, y: 0.50, w: 0.77, h: 0.35, label: 'Legal company profile details' },
  ]],
  ['staff', '08-staff-directory.png', `${SETUP_LIVE}/08-staff-directory.png`, '/nidhi/app/staff', 'Admin / Owner', 'Staff & Authority Directory (Admin View)', 'View active staff accounts, assigned branches, policy reviewer badges, and administration tabs.', [
    { n: 1, x: 0.20, y: 0.36, w: 0.77, h: 0.09, label: 'Directory, Grants & Audit tabs' },
    { n: 2, x: 0.20, y: 0.49, w: 0.77, h: 0.40, label: 'Staff table & actions' },
  ]],
  ['setup_p1', '09-company-setup-phase1.png', `${SETUP_LIVE}/09-company-setup-phase1.png`, '/nidhi/app/company/setup?phase=1', 'Maker / Checker', 'Company Setup — Legal & Statutory (Phase 1)', 'Current Phase 1 hub showing Legal Identity, Statutory Info, Financials & NOF, Rule 14 Reserve, Readiness, and Setup Summary progress ring.', [
    { n: 1, x: 0.01, y: 0.59, w: 0.17, h: 0.24, label: 'Company Setup sidebar menu' },
    { n: 2, x: 0.20, y: 0.33, w: 0.77, h: 0.09, label: 'Step progress timeline' },
    { n: 3, x: 0.77, y: 0.49, w: 0.20, h: 0.46, label: 'Setup Summary (100%)' },
  ]],
  ['p1_legal', '10-p1-legal-wizard.png', `${SETUP_LIVE}/10-p1-legal-wizard.png`, '/nidhi/app/company/setup?phase=1&section=legal&screen=P1-S02', 'Maker', 'Phase 1 — Legal Identity & Registration Wizard', 'Inside the Company Setup Wizard modal: edit registration details, office & fiscal year, directors & evidence, and review immutable history.', [
    { n: 1, x: 0.09, y: 0.28, w: 0.82, h: 0.05, label: 'Wizard / Checker Review tabs' },
    { n: 2, x: 0.09, y: 0.42, w: 0.82, h: 0.34, label: '4-step Legal Identity form' },
  ]],
  ['p1_nof', '11-p1-financials-nof.png', `${SETUP_LIVE}/11-p1-financials-nof.png`, '/nidhi/app/company/setup?phase=1&section=financials&screen=P1-S08', 'Maker / Accountant', 'Phase 1 — Financials & Server NOF Builder', 'Current Audited Financials & Server NOF Builder modal displaying equity, reserves, deductions, and period dates.', [
    { n: 1, x: 0.09, y: 0.28, w: 0.82, h: 0.05, label: 'Builder, Reconciliation & Checker tabs' },
    { n: 2, x: 0.09, y: 0.35, w: 0.50, h: 0.54, label: 'Audited NOF input fields' },
  ]],
  ['p1_review', '12-p1-checker-review.png', `${SETUP_LIVE}/12-p1-checker-review.png`, '/nidhi/app/company/setup?phase=1&section=legal&screen=P1-S03', 'Checker', 'Phase 1 — Checker Identity Review & Audit Bundle', 'Independent Checker opens the Legal Identity modal to inspect the approved baseline vs proposed revision diff and audit bundle.', [
    { n: 1, x: 0.09, y: 0.28, w: 0.82, h: 0.05, label: 'Checker Identity Review tab' },
    { n: 2, x: 0.09, y: 0.35, w: 0.82, h: 0.52, label: 'Diff review & audit bundle' },
  ]],
  ['setup_p2', '13-company-setup-phase2.png', `${SETUP_LIVE}/13-company-setup-phase2.png`, '/nidhi/app/company/setup?phase=2', 'Maker / Checker', 'Operational Infrastructure Setup (Phase 2)', 'Current Operational Setup hub showing Branches & Staff, Bank & Accounting, Membership & Shares, Task Review & Handoff, and Setup Summary ring.', [
    { n: 1, x: 0.01, y: 0.59, w: 0.17, h: 0.24, label: 'Operational Setup active' },
    { n: 2, x: 0.20, y: 0.36, w: 0.77, h: 0.09, label: 'Phase 2 workflow bar' },
    { n: 3, x: 0.77, y: 0.52, w: 0.20, h: 0.43, label: 'Setup Summary (3 of 3)' },
  ]],
  ['p2_branch', '14-p2-branch-register.png', `${SETUP_LIVE}/14-p2-branch-register.png`, '/nidhi/app/company/setup?phase=2&tab=sec05&screen=P2-S03', 'Maker / Admin', 'Operational Setup — Branch Register', 'Inside the Operational Setup Wizard: view registered office anchor, branch counts, and propose branch governance revisions.', [
    { n: 1, x: 0.09, y: 0.38, w: 0.82, h: 0.05, label: 'Section 05 sub-tabs' },
    { n: 2, x: 0.09, y: 0.49, w: 0.82, h: 0.33, label: 'Branch KPIs & register table' },
  ]],
  ['p2_limits', '15-p2-branch-limits.png', `${SETUP_LIVE}/15-p2-branch-limits.png`, '/nidhi/app/company/setup?phase=2&tab=sec05&screen=P2-S05', 'Maker / Checker', 'Operational Setup — Lifecycle, Intimation & Limits', 'Configure branch lifecycle statuses and Maker/Checker monetary approval thresholds inside the Operational Setup Wizard.', [
    { n: 1, x: 0.09, y: 0.38, w: 0.82, h: 0.05, label: 'Lifecycle, Intimation & Limits tab' },
    { n: 2, x: 0.09, y: 0.45, w: 0.82, h: 0.38, label: 'Branch rules & limits' },
  ]],
  ['p2_staff', '16-p2-staff-invite.png', `${SETUP_LIVE}/16-p2-staff-invite.png`, '/nidhi/app/staff', 'Admin / Owner', 'Create & Invite Staff Modal', 'Modal-first staff creation form capturing full name, username, mobile, optional email, and base operational role.', [
    { n: 1, x: 0.27, y: 0.27, w: 0.45, h: 0.45, label: 'Create & invite staff dialog' },
  ]],
  ['p2_authority', '17-p2-authority-handover.png', `${SETUP_LIVE}/17-p2-authority-handover.png`, '/nidhi/app/staff', 'Admin / Owner', 'Financial Authority Grants & Handover', 'Active Maker, Checker, and Teller authority grants with branch scope, documented appointment reason, and delegation/revoke actions.', [
    { n: 1, x: 0.20, y: 0.36, w: 0.77, h: 0.09, label: 'Financial Authority Grants tab' },
    { n: 2, x: 0.20, y: 0.49, w: 0.77, h: 0.35, label: 'Scoped grants table' },
  ]],
  ['p2_bank_recon', '18-p2-bank-reconciliation.png', `${SETUP_LIVE}/18-p2-bank-reconciliation.png`, '/nidhi/app/company/setup?phase=2&tab=sec06&screen=P2-S08', 'Maker / Accountant', 'Operational Setup — Bank & Accounting Registry', 'House bank accounts, COA & Opening Balances, Calendar & Periods, Statements & Matching, Teller & Vault, and Verification & Close tabs.', [
    { n: 1, x: 0.09, y: 0.38, w: 0.82, h: 0.05, label: 'Bank & Accounting tabs' },
    { n: 2, x: 0.09, y: 0.49, w: 0.82, h: 0.27, label: 'Approved house bank register' },
  ]],
  ['p2_checker', '19-p2-checker-limits.png', `${SETUP_LIVE}/19-p2-checker-limits.png`, '/nidhi/app/company/setup?phase=2&tab=tasks&screen=P2-S02', 'Checker', 'Operational Setup — Task Review & Handoff (Checker)', 'Central Phase 2 queue displaying all pending, returned, effective, and historical configuration tasks for independent review.', [
    { n: 1, x: 0.09, y: 0.28, w: 0.82, h: 0.06, label: 'Task status filter chips' },
    { n: 2, x: 0.09, y: 0.36, w: 0.82, h: 0.52, label: 'Effective & reviewable tasks' },
  ]],
  ['p2_shares', '20-p2-share-holdings.png', `${SETUP_LIVE}/20-p2-share-holdings.png`, '/nidhi/app/company/setup?phase=2&tab=sec07&screen=P2-S14', 'Maker / Accountant', 'Operational Setup — Membership & Share Policy', 'Review statutory minimum share rules, authorized capital, policy review & diff, onboarding integration, and Member 360 & Shares.', [
    { n: 1, x: 0.09, y: 0.38, w: 0.82, h: 0.05, label: 'Membership & Shares sub-tabs' },
    { n: 2, x: 0.09, y: 0.49, w: 0.82, h: 0.32, label: 'Active share policy revision' },
  ]],
  ['setup_p3', '21-company-setup-phase3.png', `${SETUP_LIVE}/21-company-setup-phase3.png`, '/nidhi/app/company/setup?phase=3', 'Maker / Compliance', 'Financial Policies & Configuration (Phase 3)', 'Current Phase 3 hub showing Deposit Policy & Limits, Withholding Tax, Premature Closure & Maturity, Customer Disclosures, and Setup Summary ring.', [
    { n: 1, x: 0.20, y: 0.35, w: 0.77, h: 0.09, label: 'Phase 3 policy timeline' },
    { n: 2, x: 0.77, y: 0.51, w: 0.20, h: 0.44, label: 'Setup Summary (100%)' },
  ]],
  ['setup_p4', '22-company-setup-phase4.png', `${SETUP_LIVE}/22-company-setup-phase4.png`, '/nidhi/app/company/setup?phase=4', 'Maker / Checker', 'Products & Account Lifecycle (Phase 4)', 'Current Phase 4 readiness overview showing FD, RD, Savings, and Lending publication/origination/servicing gates.', [
    { n: 1, x: 0.20, y: 0.36, w: 0.77, h: 0.09, label: 'Readiness, Catalogue & Manifest bar' },
    { n: 2, x: 0.20, y: 0.49, w: 0.55, h: 0.44, label: 'Product readiness cards' },
  ]],
  ['p4_lending', '23-p4-lending-scheme.png', `${SETUP_LIVE}/23-p4-lending-scheme.png`, '/nidhi/app/company/setup?phase=4', 'Maker', 'Phase 4 — Scheme Catalogue', 'Browse approved and draft Savings, FD, RD, and Secured Lending scheme versions.', [
    { n: 1, x: 0.20, y: 0.36, w: 0.77, h: 0.09, label: 'Scheme Catalogue tab' },
    { n: 2, x: 0.20, y: 0.49, w: 0.77, h: 0.42, label: 'Product schemes list' },
  ]],
  ['p4_approved', '24-p4-checker-approved.png', `${SETUP_LIVE}/24-p4-checker-approved.png`, '/nidhi/app/company/setup?phase=4', 'Checker', 'Phase 4 — Release Manifest (Checker)', 'Independent Checker view of the Phase 4 product release manifest and approval readiness.', [
    { n: 1, x: 0.20, y: 0.36, w: 0.77, h: 0.09, label: 'Release Manifest tab' },
    { n: 2, x: 0.20, y: 0.49, w: 0.77, h: 0.42, label: 'Manifest verification details' },
  ]],
  ['setup_p5', '25-company-setup-phase5.png', `${SETUP_LIVE}/25-company-setup-phase5.png`, '/nidhi/app/company/setup?phase=5', 'Maker / Compliance', 'Operational Readiness & Release Handoff (Phase 5)', 'Current 13-gate readiness tracker with Evidence & Parity, Blockers, Release Gate, UAT Tracker, and Audit & Support tabs.', [
    { n: 1, x: 0.20, y: 0.37, w: 0.77, h: 0.09, label: 'Readiness & Release timeline' },
    { n: 2, x: 0.20, y: 0.50, w: 0.77, h: 0.42, label: '13-gate readiness table' },
  ]],
  ['members', '26-members-directory.png', `${AUDIT_SS}/P02_MEMBERS_SWEEP_TC001_01_SUPERADMIN_DESKTOP_PASS.png`, '/nidhi/app/members', 'All Staff', 'Members Directory & Search', 'Search existing members before onboarding new applicants to prevent duplicates.', [
    { n: 1, x: 0.20, y: 0.14, w: 0.76, h: 0.22, label: 'Search & New Member action' },
    { n: 2, x: 0.20, y: 0.40, w: 0.76, h: 0.48, label: 'Member register & status badges' },
  ]],
  ['mem_personal', '27-member-onboarding-personal.png', `${MEM_SS}/membership-02-personal.png`, '/nidhi/app/members', 'Maker', 'Member Onboarding — Personal Information', 'Step through structured wizard tabs capturing identity, address, contact, and nominee data.', [
    { n: 1, x: 0.16, y: 0.14, w: 0.68, h: 0.68, label: 'Personal details wizard step' },
  ]],
  ['mem_doc', '28-member-kyc-document.png', `${MEM_SS}/membership-03-persisted-document.png`, '/nidhi/app/members', 'Maker', 'Member Onboarding — KYC Document Attachment', 'Upload and verify mandatory ID and address proofs linked to the member application.', [
    { n: 1, x: 0.16, y: 0.16, w: 0.68, h: 0.62, label: 'Uploaded KYC document list' },
  ]],
  ['mem_submit', '29a-member-submit-part1.png', `${TALL_PAIRS}/29-member-submit-p1.png`, '/nidhi/app/members', 'Maker', 'Member Application — Review & Submit (Part 1 of 2)', 'Top half: completed onboarding checklist and personal details summary.', [
    { n: 1, x: 0.04, y: 0.34, w: 0.92, h: 0.14, label: 'Completed step checklist' },
    { n: 2, x: 0.04, y: 0.56, w: 0.92, h: 0.34, label: 'Personal details summary' },
  ]],
  ['mem_submit_p2', '29b-member-submit-part2.png', `${TALL_PAIRS}/29-member-submit-p2.png`, '/nidhi/app/members', 'Maker', 'Member Application — Review & Submit (Part 2 of 2)', 'Bottom half: KYC proof, duplicate screening, Submit button, status, and activity log.', [
    { n: 1, x: 0.04, y: 0.05, w: 0.92, h: 0.48, label: 'KYC, screening & Submit action' },
    { n: 2, x: 0.04, y: 0.56, w: 0.92, h: 0.40, label: 'Status & activity timeline' },
  ]],
  ['mem_approve', '30a-member-checker-admission-part1.png', `${TALL_PAIRS}/30-member-checker-admission-p1.png`, '/nidhi/app/members', 'Checker', 'Member Admission Review — Lifecycle & Checklist (Part 1 of 2)', 'Top half: 8-stage onboarding lifecycle, eligibility checklist, and applicant summary.', [
    { n: 1, x: 0.02, y: 0.12, w: 0.96, h: 0.30, label: 'Onboarding & activation lifecycle' },
    { n: 2, x: 0.02, y: 0.45, w: 0.96, h: 0.35, label: 'Eligibility & approval checklist' },
  ]],
  ['mem_approve_p2', '30b-member-checker-admission-part2.png', `${TALL_PAIRS}/30-member-checker-admission-p2.png`, '/nidhi/app/members', 'Checker', 'Member Admission Review — Decision & Activity (Part 2 of 2)', 'Bottom half: review notes, Approve/Return buttons, nominee verification, and activity history.', [
    { n: 1, x: 0.02, y: 0.18, w: 0.96, h: 0.16, label: 'Notes & Approve/Return controls' },
    { n: 2, x: 0.02, y: 0.36, w: 0.96, h: 0.28, label: 'Nominee verification panel' },
  ]],
  ['shares', '31-share-capital.png', `${WP13_SS}/shares-1440.png`, '/nidhi/app/shares', 'Admin / Maker / Checker / Accountant', 'Share Capital Management', 'Manage share allocations, member holdings, certificates, transfers, and redemptions.', [
    { n: 1, x: 0.20, y: 0.14, w: 0.76, h: 0.24, label: 'Share capital KPIs' },
    { n: 2, x: 0.20, y: 0.42, w: 0.76, h: 0.46, label: 'Allotment & holdings register' },
  ]],
  ['deposits', '32-deposits-workspace.png', `${AUDIT_SS}/P04_DEPOSITS_SWEEP_TC001_01_SUPERADMIN_DESKTOP_PASS.png`, '/nidhi/app/deposits', 'All Staff', 'Deposits Hub (Savings, FD & RD)', 'Central workspace for Savings accounts, Fixed Deposits, Recurring Deposits, and approved schemes.', [
    { n: 1, x: 0.20, y: 0.12, w: 0.76, h: 0.14, label: 'Deposit module tabs' },
    { n: 2, x: 0.20, y: 0.30, w: 0.76, h: 0.56, label: 'Overview & active accounts' },
  ]],
  ['savings_panel', '33a-savings-workspace-part1.png', `${TALL_PAIRS}/33-savings-workspace-p1.png`, '/nidhi/app/deposits', 'Maker / Teller / Checker', 'Deposits & Savings Workspace (Part 1 of 2)', 'Top view: live Deposits & Maturity workspace with Open Savings Account action and scheme controls.', [
    { n: 1, x: 0.20, y: 0.13, w: 0.77, h: 0.14, label: 'Open Savings Account & tabs' },
    { n: 2, x: 0.20, y: 0.30, w: 0.77, h: 0.56, label: 'Active deposit accounts overview' },
  ]],
  ['savings_panel_p2', '33b-savings-open-modal-part2.png', `${TALL_PAIRS}/33-savings-workspace-p2.png`, '/nidhi/app/deposits', 'Maker / Teller / Checker', 'Open Savings Account Modal (Part 2 of 2)', 'Modal dialog to select an eligible member, assign account number, and post opening deposit.', [
    { n: 1, x: 0.27, y: 0.33, w: 0.45, h: 0.33, label: 'Open Savings Account form' },
  ]],
  ['dep_eligible', '34a-member-360-eligibility-part1.png', `${TALL_PAIRS}/34-deposit-member-eligible-p1.png`, '/nidhi/app/members', 'Maker', 'Member 360° & Activation Lifecycle (Part 1 of 2)', 'Top half: active member KPIs (shares, deposits, loans) and completed 8-stage lifecycle.', [
    { n: 1, x: 0.20, y: 0.20, w: 0.76, h: 0.16, label: 'Member holdings KPIs' },
    { n: 2, x: 0.20, y: 0.40, w: 0.76, h: 0.50, label: 'Activation lifecycle status' },
  ]],
  ['dep_eligible_p2', '34b-member-360-services-part2.png', `${TALL_PAIRS}/34-deposit-member-eligible-p2.png`, '/nidhi/app/members', 'Maker', 'Member 360° — Eligible Services (Part 2 of 2)', 'Bottom half: eligible actions (Shares, FD, RD, Savings, Statements, Collections) and eligibility checks.', [
    { n: 1, x: 0.02, y: 0.06, w: 0.96, h: 0.62, label: 'Eligible member services grid' },
  ]],
  ['dep_catalogue', '35-deposit-scheme-catalogue.png', `${DEP_SS}/ds04-scheme-catalogue.png`, '/nidhi/app/deposits', 'Maker / Checker', 'Approved Deposit Scheme Catalogue', 'Displays Checker-approved FD, RD, and Savings schemes available for new member accounts.', [
    { n: 1, x: 0.18, y: 0.16, w: 0.74, h: 0.64, label: 'Approved deposit schemes' },
  ]],
  ['fd_wizard', '36-fd-opening-wizard.png', `${DEP_SS}/ds09-open-fd-wizard.png`, '/nidhi/app/deposits', 'Maker', 'Open Fixed Deposit Wizard', 'Enter principal, tenure, payout frequency, and nominee to generate a maturity quote.', [
    { n: 1, x: 0.16, y: 0.14, w: 0.68, h: 0.68, label: 'FD opening inputs & quote' },
  ]],
  ['fd_submitted', '37-fd-submitted.png', `${DEP_SS}/ds10-fd-submitted.png`, '/nidhi/app/deposits', 'Maker / Checker', 'Fixed Deposit Pending Approval', 'Submitted FD awaits independent Checker verification before activation.', [
    { n: 1, x: 0.18, y: 0.18, w: 0.72, h: 0.58, label: 'Pending review state' },
  ]],
  ['fd_active', '38a-fd-active-overview-part1.png', `${TALL_PAIRS}/38-fd-active-certificate-p1.png`, '/nidhi/app/deposits', 'All Staff', 'Active FD 360° — Timeline & Contract (Part 1 of 2)', 'Top half: 5-stage FD timeline, posted principal, maturity date, contract details, and action buttons.', [
    { n: 1, x: 0.02, y: 0.12, w: 0.96, h: 0.14, label: 'FD lifecycle timeline' },
    { n: 2, x: 0.02, y: 0.30, w: 0.96, h: 0.64, label: 'KPIs, contract & actions' },
  ]],
  ['fd_active_p2', '38b-fd-active-certificate-part2.png', `${TALL_PAIRS}/38-fd-active-certificate-p2.png`, '/nidhi/app/deposits', 'All Staff', 'Active FD — Certificate & Financial Events (Part 2 of 2)', 'Bottom half: official sandbox-watermarked Fixed Deposit Certificate and posted financial events.', [
    { n: 1, x: 0.02, y: 0.22, w: 0.96, h: 0.54, label: 'Fixed Deposit Certificate' },
    { n: 2, x: 0.02, y: 0.80, w: 0.96, h: 0.17, label: 'Posted financial events' },
  ]],
  ['rd_account', '39a-rd-account-360-part1.png', `${TALL_PAIRS}/39-rd-account-360-p1.png`, '/nidhi/app/deposits', 'All Staff', 'Recurring Deposit (RD) Account 360° (Part 1 of 2)', 'Live top view: 5-stage RD lifecycle, monthly instalment, progress (1/36), maturity date, and contract details.', [
    { n: 1, x: 0.20, y: 0.44, w: 0.77, h: 0.11, label: 'RD lifecycle bar' },
    { n: 2, x: 0.20, y: 0.59, w: 0.77, h: 0.38, label: 'KPIs, contract & actions' },
  ]],
  ['rd_account_p2', '39b-rd-account-schedule-part2.png', `${TALL_PAIRS}/39-rd-account-360-p2.png`, '/nidhi/app/deposits', 'All Staff', 'Recurring Deposit — Schedule & Events (Part 2 of 2)', 'Live bottom view: instalment schedule rows, certificate issue button, and posted financial events.', [
    { n: 1, x: 0.20, y: 0.12, w: 0.77, h: 0.60, label: 'RD instalment schedule' },
    { n: 2, x: 0.20, y: 0.76, w: 0.77, h: 0.22, label: 'Certificates & Financial Events' },
  ]],
  ['fd_closure', '40-deposit-maturity-closure.png', `${DEP_SS}/ds15-maturity-closure.png`, '/nidhi/app/deposits', 'Maker / Checker', 'Deposit Maturity & Premature Closure', 'Shows Rule 13(6) lock-in/penalty calculation, prior paid interest adjustment, and approval flow.', [
    { n: 1, x: 0.18, y: 0.16, w: 0.74, h: 0.64, label: 'Closure calculation & approval' },
  ]],
  ['lending', '41-lending-workspace.png', `${AUDIT_SS}/P04_LENDING_SWEEP_TC001_01_SUPERADMIN_DESKTOP_PASS.png`, '/nidhi/app/lending', 'All Staff', 'Loans & Secured Lending Workspace', 'Manage loan schemes, quotations, applications, sanctions, disbursements, repayments, and closures.', [
    { n: 1, x: 0.20, y: 0.14, w: 0.76, h: 0.26, label: 'Lending summary & actions' },
    { n: 2, x: 0.20, y: 0.44, w: 0.76, h: 0.44, label: 'Active loans & applications' },
  ]],
  ['p5_valuation', '42a-collateral-gold-intake-part1.png', `${TALL_PAIRS}/42-collateral-valuation-p1.png`, '/nidhi/app/lending', 'Maker', 'Collateral & Custody — Gold / Silver Intake (Part 1 of 2)', 'Live top view: Secured Lending KPIs, active Collateral & Custody tab, and Gold/Silver valuation form.', [
    { n: 1, x: 0.20, y: 0.40, w: 0.77, h: 0.09, label: 'Collateral & Custody tab' },
    { n: 2, x: 0.20, y: 0.52, w: 0.77, h: 0.45, label: 'Gold / Silver intake fields' },
  ]],
  ['p5_valuation_p2', '42b-collateral-property-table-part2.png', `${TALL_PAIRS}/42-collateral-valuation-p2.png`, '/nidhi/app/lending', 'Maker', 'Collateral & Custody — Property & Foreclosure (Part 2 of 2)', 'Live bottom view: Property intake form, in-custody collateral register table, and Foreclosure Quote panel.', [
    { n: 1, x: 0.20, y: 0.18, w: 0.77, h: 0.36, label: 'Property intake fields' },
    { n: 2, x: 0.20, y: 0.55, w: 0.77, h: 0.42, label: 'Custody table & foreclosure quote' },
  ]],
  ['p5_custody', '43-collateral-custody.png', `${SETUP_P5}/p5-02-lending-custody-checker.png`, '/nidhi/app/lending', 'Checker', 'Collateral Custody Verification (Checker)', 'Independent Checker confirms physical vault packet custody before loan disbursement.', [
    { n: 1, x: 0.16, y: 0.16, w: 0.68, h: 0.64, label: 'Dual-control custody sign-off' },
  ]],
  ['collections', '44-collections-workspace.png', `${AUDIT_SS}/P05_COLLECTIONS_SWEEP_TC001_01_SUPERADMIN_DESKTOP_PASS.png`, '/nidhi/app/collections', 'Agent / Teller / Manager', 'Collections Management Workspace', 'Look up member dues, record cash/cheque/digital collections, and reconcile daily receipts.', [
    { n: 1, x: 0.20, y: 0.14, w: 0.76, h: 0.26, label: 'Collection summary cards' },
    { n: 2, x: 0.20, y: 0.44, w: 0.76, h: 0.44, label: 'Due accounts & receipts' },
  ]],
  ['teller', '45-teller-workspace.png', `${AUDIT_SS}/P02_TELLER_SWEEP_TC001_01_TELLER_DESKTOP_PASS.png`, '/nidhi/app/teller', 'Teller', 'Teller Cash Drawer (Least-Privilege View)', 'Pure Teller sidebar shows only counter operations — Governance, Setup, and Staff links are hidden.', [
    { n: 1, x: 0.01, y: 0.08, w: 0.17, h: 0.62, label: 'Least-privilege teller menu' },
    { n: 2, x: 0.20, y: 0.16, w: 0.76, h: 0.68, label: 'Cash session & counter controls' },
  ]],
  ['teller_open', '46-teller-open-session-modal.png', `${TELLER_SS}/03-open-session-modal.png`, '/nidhi/app/teller', 'Teller', 'Open Cash Drawer Session Modal', 'Confirm business date and opening cash balance before starting counter transactions.', [
    { n: 1, x: 0.24, y: 0.20, w: 0.52, h: 0.56, label: 'Opening balance & confirmation' },
  ]],
  ['teller_movements', '47-teller-movements.png', `${TELLER_SS}/09-movements-populated.png`, '/nidhi/app/teller', 'Teller / Checker', 'Teller Counter Movements', 'Chronological list of receipts, withdrawals, vault transfers, and running drawer balance.', [
    { n: 1, x: 0.18, y: 0.18, w: 0.76, h: 0.62, label: 'Posted cash movements' },
  ]],
  ['teller_cheques', '48-cheques-register.png', `${TELLER_SS}/10a-cheques-maker-populated.png`, '/nidhi/app/teller', 'Teller / Maker', 'Cheque Register (Pending & Cleared)', 'Track received cheques; member balances update strictly after clearing confirmation.', [
    { n: 1, x: 0.18, y: 0.18, w: 0.76, h: 0.64, label: 'Cheque statuses & actions' },
  ]],
  ['teller_cheque_modal', '49-receive-cheque-modal.png', `${TELLER_SS}/05-receive-cheque-modal.png`, '/nidhi/app/teller', 'Teller / Agent', 'Receive Cheque / Payment Modal', 'Log cheque number, bank, date, drawer, and amount cleanly inside a centered modal dialog.', [
    { n: 1, x: 0.22, y: 0.16, w: 0.56, h: 0.66, label: 'Cheque entry fields' },
  ]],
  ['teller_cheque_done', '50-cheques-cleared.png', `${TELLER_SS}/10-cheques-all-done.png`, '/nidhi/app/teller', 'Checker / Accountant', 'Cheques Cleared & Reconciled', 'Completed cheque lifecycle showing cleared status and audit references.', [
    { n: 1, x: 0.18, y: 0.18, w: 0.76, h: 0.62, label: 'Cleared cheque records' },
  ]],
  ['teller_checker', '51-teller-checker-close.png', `${TELLER_SS}/11-session-checker-1440.png`, '/nidhi/app/teller', 'Checker', 'Teller Day-End Session (Checker Review)', 'Independent Checker reviews physical closing cash count and approves session lock.', [
    { n: 1, x: 0.18, y: 0.16, w: 0.76, h: 0.64, label: 'Day-end reconciliation & approve' },
  ]],
  ['accounting', '52-accounting-ledger.png', `${AUDIT_SS}/P02_ACCOUNTING_SWEEP_TC001_01_SUPERADMIN_DESKTOP_PASS.png`, '/nidhi/app/accounting', 'Accountant / Admin', 'Accounting, Ledger & Trial Balance', 'Inspect Chart of Accounts, General Ledger, subledger totals, Trial Balance, and exports.', [
    { n: 1, x: 0.20, y: 0.14, w: 0.76, h: 0.28, label: 'Ledger KPIs & date filter' },
    { n: 2, x: 0.20, y: 0.45, w: 0.76, h: 0.44, label: 'Registers & accounting tables' },
  ]],
  ['approvals_maker', '53-approvals-maker.png', `${AUDIT_SS}/P05_APPROVALS_SWEEP_TC001_01_SUPERADMIN_DESKTOP_PASS.png`, '/nidhi/app/approvals', 'Maker / Admin', 'Approvals Queue (Submitter View)', 'Track pending, approved, and returned submissions with full Maker/Checker attribution.', [
    { n: 1, x: 0.20, y: 0.14, w: 0.76, h: 0.24, label: 'Queue counts & filters' },
    { n: 2, x: 0.20, y: 0.42, w: 0.76, h: 0.46, label: 'Approval request rows' },
  ]],
  ['approvals_checker', '54-approvals-checker.png', `${AUDIT_SS}/P05_APPROVALS_SWEEP_TC001_01_CHECKER_DESKTOP_PASS.png`, '/nidhi/app/approvals', 'Checker', 'Approvals Queue (Checker Review View)', 'Authorized Checker reviews pending items submitted by other users and records decisions.', [
    { n: 1, x: 0.20, y: 0.14, w: 0.76, h: 0.24, label: 'Pending review counters' },
    { n: 2, x: 0.20, y: 0.42, w: 0.76, h: 0.46, label: 'Review & decision actions' },
  ]],
  ['compliance', '55-compliance-governance.png', `${AUDIT_SS}/P01_COMPLIANCE_SWEEP_TC001_01_SUPERADMIN_DESKTOP_PASS.png`, '/nidhi/app/compliance', 'Compliance / Admin', 'Compliance & Governance Report', 'Inspect as-of-date statutory snapshots, source library completeness, and audit logs.', [
    { n: 1, x: 0.20, y: 0.14, w: 0.76, h: 0.24, label: 'As-of date & report controls' },
    { n: 2, x: 0.20, y: 0.42, w: 0.76, h: 0.46, label: 'Compliance & reserve summary' },
  ]],
  ['sandbox', '56-sandbox-studio.png', `${AUDIT_SS}/P05_SANDBOX_SB01_TC001_01_MAKER_DESKTOP_PASS.png`, '/nidhi/app/sandbox', 'Admin / Maker / Checker', 'Financial Practice Sandbox', 'Isolated simulation engine for safe training — production financial execution is always OFF.', [
    { n: 1, x: 0.20, y: 0.14, w: 0.76, h: 0.22, label: 'Sandbox safety indicator' },
    { n: 2, x: 0.20, y: 0.40, w: 0.76, h: 0.48, label: 'Simulation scenarios & events' },
  ]],
  ['member_portal', '57-member-portal-mobile.png', `${WP25_SS}/wp25-member-statement-390.png`, '/nidhi/member', 'Member', 'Member Self-Service Statement (Mobile)', 'Registered members view only their own account statements and receipts safely.', [
    { n: 1, x: 0.04, y: 0.12, w: 0.92, h: 0.74, label: 'Personal account statement' },
  ]],
];

function escXml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function buildOverlaySvg(w, h, title, annotations) {
  const legendH = 54;
  const boxes = annotations.map((a) => {
    const rx = Math.round(a.x * w);
    const ry = Math.round(a.y * h);
    const rw = Math.round(a.w * w);
    const rh = Math.round(a.h * h);
    const bx = Math.max(18, Math.min(w - 18, rx + 12));
    const by = Math.max(18, Math.min(h - 18, ry + 12));
    return `
      <rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" rx="10" fill="rgba(109,40,217,0.08)" stroke="#6d28d9" stroke-width="3" stroke-dasharray="10 6"/>
      <circle cx="${bx}" cy="${by}" r="15" fill="#6d28d9" stroke="#ffffff" stroke-width="2.5"/>
      <text x="${bx}" y="${by + 5}" font-family="Segoe UI, Arial, sans-serif" font-size="14" font-weight="800" fill="#ffffff" text-anchor="middle">${a.n}</text>`;
  }).join('');

  const legendItems = annotations.map((a) => `(${a.n}) ${a.label}`).join('   ·   ');
  const fontSize = w < 600 ? 12 : 14;
  const totalH = h + legendH;

  return {
    totalH,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${totalH}">
      ${boxes}
      <rect x="0" y="${h}" width="${w}" height="${legendH}" fill="#2e1065"/>
      <text x="18" y="${h + 21}" font-family="Segoe UI, Arial, sans-serif" font-size="${fontSize}" font-weight="700" fill="#ffffff">${escXml(title)} — DEMO / SYNTHETIC DATA</text>
      <text x="18" y="${h + 41}" font-family="Segoe UI, Arial, sans-serif" font-size="${Math.max(11, fontSize - 2)}" fill="#ddd6fe">${escXml(legendItems)}</text>
    </svg>`,
  };
}

const manifest = [];
let missing = 0;

for (const [key, file, source, route, roleLabel, title, caption, annotations] of CURATED) {
  if (!fs.existsSync(source)) {
    console.warn(`MISSING SOURCE: ${source} (${key})`);
    missing++;
    continue;
  }
  const origOut = path.join(ORIG_DIR, file);
  const annotOut = path.join(ANNOT_DIR, file);
  fs.copyFileSync(source, origOut);

  const meta = await sharp(origOut).metadata();
  const w = meta.width || 1440;
  const h = meta.height || 900;
  const { totalH, svg } = buildOverlaySvg(w, h, title, annotations);

  await sharp(origOut)
    .extend({ bottom: totalH - h, background: { r: 46, g: 16, b: 101, alpha: 1 } })
    .composite([{ input: Buffer.from(svg), top: 0, left: 0 }])
    .png({ compressionLevel: 7 })
    .toFile(annotOut);

  manifest.push({ key, file, source, route, roleLabel, title, caption, width: w, height: h, annotationsCount: annotations.length });
  console.log(`OK ${file} (${w}x${h}, ${annotations.length} callouts)`);
}

fs.writeFileSync('documentation-validation/screenshot-manifest.json', JSON.stringify(manifest, null, 2));
console.log(`DONE: ${manifest.length} screenshots curated & annotated (${missing} missing)`);
if (missing > 0) process.exitCode = 1;
