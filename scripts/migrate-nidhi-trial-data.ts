import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { Prisma } from '@prisma/client';
import prisma from '../lib/db';
import { formatBusinessDate } from '../lib/businessTime';
import { encryptField } from '../lib/pii';
import { nidhiPostingIntentRef, runNidhiLedgerTransaction, sandboxLedgerBusinessDay } from '../lib/accounting/nidhiLedger';
import { buildSandboxLedgerMatrixSummary, ensureNidhiSandboxCoaAndPeriodInTx } from '../lib/nidhi/activation';
import { isAuthorityGrantActive, readAuthorityGrantsInTx } from '../lib/nidhi/authority';
import { getNidhiEdition, NIDHI_APP_TYPE } from '../lib/nidhi/edition';
import { prepareEncryptedEvidence, storeEncryptedEvidenceInTx } from '../lib/nidhi/evidenceStorage';
import { commandRules } from '../lib/nidhi/policy';
import { recordSandboxPolicyDecision, type NidhiPolicyActor } from '../lib/nidhi/policyStore';
import { evaluateStatutoryCompliance, persistEvaluationSnapshotInTx } from '../lib/nidhi/regulatory/evaluator';
import { loadOnboardingPolicy, requireCurrentOnboardingKyc } from '../lib/nidhi/membership/onboardingPolicy';
import { requireNidhiDepositShareEligibility } from '../lib/nidhi/membership/members';
import {
  allotNidhiShares,
  postNidhiShareSubscription,
  requestNidhiShares,
  shareAllotmentDraft,
  shareSubscriptionDraft,
} from '../lib/nidhi/membership/shares';
import { issueOrReprintNidhiShareCertificate } from '../lib/nidhi/membership/shareLifecycle';
import {
  applyNidhiDepositAccount,
  approveNidhiDepositAccount,
  depositAccountAdmissionIntent,
  fixedDepositFundingDraft,
  fundNidhiFixedDeposit,
} from '../lib/nidhi/deposits/accounts';
import { depositCalendarDay } from '../lib/nidhi/deposits/calculation';
import {
  approveDepositProductRetirement,
  approveNidhiDepositProduct,
  depositProductIntent,
  isDepositProductVersionRetiredInTx,
  proposeDepositProductRetirement,
  proposeNidhiDepositProduct,
  quoteNidhiDeposit,
} from '../lib/nidhi/deposits/products';
import { postNidhiRecurringReceiptInTx, recurringDraft } from '../lib/nidhi/deposits/recurring';
import {
  buildNidhiLoanFundingApprovalIntent,
  buildNidhiLoanFundingDraft,
  buildNidhiLoanSanctionIntent,
  fundNidhiSecuredLoanInTx,
  sanctionNidhiSecuredLoanInTx,
} from '../lib/nidhi/lending';
import { normalizeModuleList } from '../types/modules';

const SYNTHETIC_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

const HIST_POLICY_VERSION_CODE = 'NIDHI-TRIAL-HIST-2025';
const TRIAL_STATEMENT_FILE = 'trial-sheet-2025-2026-statement.csv';
const FD_SCHEME_CODE = 'fd-trial-1025-r13';
const LEGACY_FD_SCHEME_CODE = 'fd-trial-1025';
const RD_SCHEME_CODE = 'rd-trial-911';
const TARGET_DEPOSIT_CAP = '25000000.00';

type TrialMemberSpec = Readonly<{
  seq: number;
  name: string;
  phone: string;
  address: string;
  aadhaarLast4: string;
  panMasked: string;
  nomineeName: string;
  nomineeRelation: string;
  joinedOn: string;
  shareCount: number;
}>;

const TRIAL_MEMBERS: readonly TrialMemberSpec[] = [
  { seq: 1, name: 'Trial Shareholder 01', phone: '9000100001', address: 'Plot 01, Synthetic Sandbox Avenue, Chennai', aadhaarLast4: '1001', panMasked: '******101A', nomineeName: 'Trial Nominee 01', nomineeRelation: 'spouse', joinedOn: '2025-10-13', shareCount: 10 },
  { seq: 2, name: 'Trial Shareholder 02', phone: '9000100002', address: 'Plot 02, Synthetic Sandbox Avenue, Chennai', aadhaarLast4: '1002', panMasked: '******102A', nomineeName: 'Trial Nominee 02', nomineeRelation: 'spouse', joinedOn: '2025-12-01', shareCount: 100 },
  { seq: 3, name: 'Trial Shareholder 03', phone: '9000100003', address: 'Plot 03, Synthetic Sandbox Avenue, Chennai', aadhaarLast4: '1003', panMasked: '******103A', nomineeName: 'Trial Nominee 03', nomineeRelation: 'spouse', joinedOn: '2025-11-01', shareCount: 10 },
  { seq: 4, name: 'Trial RD Member 04', phone: '9000100004', address: 'Plot 04, Synthetic Sandbox Avenue, Chennai', aadhaarLast4: '1004', panMasked: '******104A', nomineeName: 'Trial Nominee 04', nomineeRelation: 'spouse', joinedOn: '2025-10-10', shareCount: 10 },
  { seq: 5, name: 'Trial RD Member 05', phone: '9000100005', address: 'Plot 05, Synthetic Sandbox Avenue, Chennai', aadhaarLast4: '1005', panMasked: '******105A', nomineeName: 'Trial Nominee 05', nomineeRelation: 'spouse', joinedOn: '2025-10-09', shareCount: 10 },
  { seq: 6, name: 'Trial RD Member 06', phone: '9000100006', address: 'Plot 06, Synthetic Sandbox Avenue, Chennai', aadhaarLast4: '1006', panMasked: '******106A', nomineeName: 'Trial Nominee 06', nomineeRelation: 'spouse', joinedOn: '2025-10-13', shareCount: 10 },
  { seq: 7, name: 'Trial RD Member 07', phone: '9000100007', address: 'Plot 07, Synthetic Sandbox Avenue, Chennai', aadhaarLast4: '1007', panMasked: '******107A', nomineeName: 'Trial Nominee 07', nomineeRelation: 'spouse', joinedOn: '2026-01-09', shareCount: 10 },
  { seq: 8, name: 'Trial FD Member 08', phone: '9000100008', address: 'Plot 08, Synthetic Sandbox Avenue, Chennai', aadhaarLast4: '1008', panMasked: '******108A', nomineeName: 'Trial Nominee 08', nomineeRelation: 'spouse', joinedOn: '2026-04-02', shareCount: 10 },
  { seq: 9, name: 'Trial FD Member 09', phone: '9000100009', address: 'Plot 09, Synthetic Sandbox Avenue, Chennai', aadhaarLast4: '1009', panMasked: '******109A', nomineeName: 'Trial Nominee 09', nomineeRelation: 'spouse', joinedOn: '2026-04-02', shareCount: 10 },
  { seq: 10, name: 'Trial FD Member 10', phone: '9000100010', address: 'Plot 10, Synthetic Sandbox Avenue, Chennai', aadhaarLast4: '1010', panMasked: '******110A', nomineeName: 'Trial Nominee 10', nomineeRelation: 'spouse', joinedOn: '2026-04-03', shareCount: 10 },
  { seq: 11, name: 'Trial Loan Member 11', phone: '9000100011', address: 'Plot 11, Synthetic Sandbox Avenue, Chennai', aadhaarLast4: '1011', panMasked: '******111A', nomineeName: 'Trial Nominee 11', nomineeRelation: 'spouse', joinedOn: '2026-06-29', shareCount: 10 },
  { seq: 12, name: 'Trial Loan Member 12', phone: '9000100012', address: 'Plot 12, Synthetic Sandbox Avenue, Chennai', aadhaarLast4: '1012', panMasked: '******112A', nomineeName: 'Trial Nominee 12', nomineeRelation: 'spouse', joinedOn: '2026-06-22', shareCount: 10 },
  { seq: 13, name: 'Trial Loan Member 13', phone: '9000100013', address: 'Plot 13, Synthetic Sandbox Avenue, Chennai', aadhaarLast4: '1013', panMasked: '******113A', nomineeName: 'Trial Nominee 13', nomineeRelation: 'spouse', joinedOn: '2026-04-01', shareCount: 10 },
  { seq: 14, name: 'Trial Loan Member 14', phone: '9000100014', address: 'Plot 14, Synthetic Sandbox Avenue, Chennai', aadhaarLast4: '1014', panMasked: '******114A', nomineeName: 'Trial Nominee 14', nomineeRelation: 'spouse', joinedOn: '2026-06-13', shareCount: 10 },
  { seq: 15, name: 'Trial Loan Member 15', phone: '9000100015', address: 'Plot 15, Synthetic Sandbox Avenue, Chennai', aadhaarLast4: '1015', panMasked: '******115A', nomineeName: 'Trial Nominee 15', nomineeRelation: 'spouse', joinedOn: '2026-07-16', shareCount: 10 },
];

const FD_SPECS = [
  { memberNumber: 'TRIAL-MEM-008', accNum: 'FD-TRIAL-001', reqKey: 'trial-fd-trial-001', openedOn: '2026-04-02', tenureMonths: 12, amount: '214400.00' },
  { memberNumber: 'TRIAL-MEM-009', accNum: 'FD-TRIAL-002', reqKey: 'trial-fd-trial-002', openedOn: '2026-04-02', tenureMonths: 12, amount: '2250000.00' },
  { memberNumber: 'TRIAL-MEM-010', accNum: 'FD-TRIAL-003', reqKey: 'trial-fd-trial-003', openedOn: '2026-04-03', tenureMonths: 12, amount: '500000.00' },
] as const;

const RD_SPECS = [
  { memberNumber: 'TRIAL-MEM-004', accNum: 'RD-101-2025', reqKey: 'trial-rd-101-2025', openedOn: '2025-10-10', tenureMonths: 12, amount: '15000.00' },
  { memberNumber: 'TRIAL-MEM-005', accNum: 'RD-102-2025', reqKey: 'trial-rd-102-2025', openedOn: '2025-10-09', tenureMonths: 12, amount: '2000.00' },
  { memberNumber: 'TRIAL-MEM-006', accNum: 'RD-103-2025', reqKey: 'trial-rd-103-2025', openedOn: '2025-10-13', tenureMonths: 36, amount: '10000.00' },
  { memberNumber: 'TRIAL-MEM-007', accNum: 'RD-46-2026', reqKey: 'trial-rd-46-2026', openedOn: '2026-01-09', tenureMonths: 36, amount: '5000.00' },
] as const;

const LOAN_SPECS = [
  { draftKey: 'trial-loan-001', memberNumber: 'TRIAL-MEM-011', loanCode: 'LN-TRIAL-001', principal: '494000.00', startDate: '2026-06-29', tenureMonths: 12, annualRatePct: 14.75 },
  { draftKey: 'trial-loan-002', memberNumber: 'TRIAL-MEM-012', loanCode: 'LN-TRIAL-002', principal: '200000.00', startDate: '2026-06-22', tenureMonths: 12, annualRatePct: 14.75 },
  { draftKey: 'trial-loan-003', memberNumber: 'TRIAL-MEM-013', loanCode: 'LN-TRIAL-003', principal: '55581.00', startDate: '2026-04-01', tenureMonths: 12, annualRatePct: 14.75 },
  { draftKey: 'trial-loan-004', memberNumber: 'TRIAL-MEM-014', loanCode: 'LN-TRIAL-004', principal: '500000.00', startDate: '2026-06-13', tenureMonths: 12, annualRatePct: 14.75 },
  { draftKey: 'trial-loan-005', memberNumber: 'TRIAL-MEM-015', loanCode: 'LN-TRIAL-005', principal: '350000.00', startDate: '2026-07-16', tenureMonths: 12, annualRatePct: 14.75 },
] as const;

function loadEnvDefaults() {
  for (const filePath of ['.env.nidhi', '.env']) {
    if (!existsSync(filePath)) continue;
    for (const line of readFileSync(filePath, 'utf8').split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      if (process.env[key] !== undefined) continue;
      let value = trimmed.slice(eq + 1).trim();
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      process.env[key] = value;
    }
  }
}

function digest(label: string, payload: unknown): string {
  return createHash('sha256').update(JSON.stringify({ label, payload })).digest('hex');
}

function assertSandboxDatabaseUrl(rawUrl: string | undefined): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl ?? '');
  } catch {
    throw new Error('NIDHI_TRIAL_DB_URL_INVALID');
  }
  if (parsed.protocol !== 'mysql:' || !/^\/nidhi_sandbox_[a-z0-9_]+$/.test(parsed.pathname)) {
    throw new Error('NIDHI_TRIAL_SANDBOX_SCHEMA_REQUIRED');
  }
  return parsed.pathname.slice(1);
}

async function resolveBranchAndActors(tenantId: string, appType: typeof NIDHI_APP_TYPE) {
  const branches = await prisma.branch.findMany({
    where: { tenantId, status: 'active', deletedAt: null },
    select: { id: true, code: true, enabledModules: true },
    orderBy: [{ code: 'asc' }],
  });
  const eligible = branches.filter((b) => normalizeModuleList(b.enabledModules).includes(appType));
  const branch = eligible.find((b) => b.code === 'HO') ?? eligible[0];
  if (!branch) throw new Error('NIDHI_TRIAL_ACTIVE_BRANCH_REQUIRED');

  const grants = await readAuthorityGrantsInTx(prisma, tenantId);
  const staff = await prisma.user.findMany({
    where: {
      tenantId,
      appType,
      role: { in: ['admin', 'superadmin'] },
      status: 'active',
      deletedAt: null,
    },
    select: { id: true, username: true, role: true },
  });
  const byId = new Map(staff.map((u) => [u.id, u]));

  const makerGrant = grants.find((g) => g.role === 'maker' && isAuthorityGrantActive(g, branch.id) && byId.has(g.userId));
  const checkerGrant = grants.find((g) => g.role === 'checker' && isAuthorityGrantActive(g, branch.id) && byId.has(g.userId));

  const maker =
    (makerGrant ? byId.get(makerGrant.userId) : undefined) ??
    staff.find((u) => u.username === 'nidhi_maker');
  const checker =
    (checkerGrant ? byId.get(checkerGrant.userId) : undefined) ??
    staff.find((u) => u.username === 'nidhi_checker');

  if (!maker || !checker) throw new Error('NIDHI_TRIAL_MAKER_CHECKER_REQUIRED');
  if (maker.id === checker.id) throw new Error('NIDHI_TRIAL_SEPARATION_OF_DUTIES_VIOLATION');

  const makerActor: NidhiPolicyActor = { tenantId, appType, branchId: branch.id, userId: maker.id, role: maker.role };
  const checkerActor: NidhiPolicyActor = { tenantId, appType, branchId: branch.id, userId: checker.id, role: checker.role };
  return { branch, makerActor, checkerActor };
}

async function ensureSettlementBankAndStatement(
  tenantId: string,
  appType: string,
  branchId: string,
  checkerId: string,
) {
  const bankCoa = await prisma.account.findUniqueOrThrow({
    where: { tenantId_code: { tenantId, code: '1201' } },
    select: { id: true },
  });

  let bankAccount = await prisma.bankAccount.findFirst({
    where: { tenantId, appType, branchId, ledgerAccountId: bankCoa.id, isActive: true },
    orderBy: { createdAt: 'asc' },
  });
  if (!bankAccount) {
    bankAccount = await prisma.bankAccount.upsert({
      where: { tenantId_appType_accountNo: { tenantId, appType, accountNo: '999900001201' } },
      update: { isActive: true, ledgerAccountId: bankCoa.id },
      create: {
        tenantId,
        appType,
        branchId,
        name: 'Nidhi Sandbox Settlement Bank',
        bankName: 'Synthetic Bank',
        accountNo: '999900001201',
        ifsc: 'SYNT0001201',
        ledgerAccountId: bankCoa.id,
        openingBalance: '1000000.00',
        openingAsOf: new Date('2025-01-01T00:00:00.000Z'),
        isActive: true,
      },
    });
  }

  let statement = await prisma.bankStatement.findFirst({
    where: { bankAccountId: bankAccount.id, fileName: TRIAL_STATEMENT_FILE },
  });
  if (!statement) {
    statement = await prisma.bankStatement.create({
      data: {
        bankAccountId: bankAccount.id,
        fileName: TRIAL_STATEMENT_FILE,
        fileFormat: 'csv',
        statementFrom: new Date('2025-01-01T00:00:00.000Z'),
        statementTo: new Date('2026-12-31T00:00:00.000Z'),
        openingBalance: new Prisma.Decimal('10000000.00'),
        closingBalance: new Prisma.Decimal('10000000.00'),
        status: 'imported',
        importedById: checkerId,
      },
    });
  }
  return { bankAccount, statement };
}

async function ensureOpenPeriods(tenantId: string, appType: string, today: string) {
  const keys = new Set<string>();
  for (let m = 10; m <= 12; m += 1) keys.add(`2025-${String(m).padStart(2, '0')}`);
  for (let m = 1; m <= 12; m += 1) keys.add(`2026-${String(m).padStart(2, '0')}`);
  keys.add(today.slice(0, 7));

  for (const periodKey of [...keys].sort()) {
    const [yearStr, monthStr] = periodKey.split('-');
    const year = Number(yearStr);
    const month = Number(monthStr);
    const periodFrom = new Date(Date.UTC(year, month - 1, 1));
    const periodTo = new Date(Date.UTC(year, month, 0));
    const fiscalYear = month >= 4
      ? `FY${year}-${String((year + 1) % 100).padStart(2, '0')}`
      : `FY${year - 1}-${String(year % 100).padStart(2, '0')}`;
    await prisma.accountingPeriod.upsert({
      where: { tenantId_appType_periodKey: { tenantId, appType, periodKey } },
      update: { status: 'open' },
      create: { tenantId, appType, periodKey, periodFrom, periodTo, fiscalYear, status: 'open' },
    });
  }
}

async function ensureCompanyProfile(
  tenantId: string,
  appType: string,
  makerId: string,
  checkerId: string,
  allPostingDates: string[],
) {
  const now = new Date();
  const existing = await prisma.nidhiCompanyApplicabilityProfile.findFirst({
    where: { tenantId, appType, approvedAt: { not: null } },
    orderBy: { revision: 'desc' },
  });

  if (!existing) {
    await prisma.nidhiCompanyApplicabilityProfile.create({
      data: {
        tenantId,
        appType,
        revision: 1,
        legalName: 'Navodaya Nidhi Limited (Synthetic Sandbox)',
        incorporationDate: new Date('2017-06-15T00:00:00.000Z'),
        cohort: 'COHORT_2014_2019',
        declarationStatus: 'DECLARED',
        gazetteReference: 'G.S.R. 258(E)',
        commencementVerified: true,
        fitAndProperVerified: true,
        operatingStatus: 'SANDBOX_ACTIVE',
        registeredState: 'Tamil Nadu',
        registeredDistrict: 'Chennai',
        threeConsecutiveProfitYears: true,
        auditedDepositTotal: new Prisma.Decimal('45000000.00'),
        auditedStatementDate: now,
        auditedPaidUpCapital: new Prisma.Decimal('1500000.00'),
        auditedFreeReserves: new Prisma.Decimal('3000000.00'),
        accumulatedLosses: new Prisma.Decimal('0.00'),
        intangibleAssets: new Prisma.Decimal('0.00'),
        externalDepositRateCapPct: new Prisma.Decimal('12.50'),
        externalRateSourceRef: 'SRC-RBI-NBFC',
        highestOfferedDepositRatePct: new Prisma.Decimal('11.00'),
        savingsBenchmarkRatePct: new Prisma.Decimal('3.50'),
        fieldCollectionPermitted: false,
        isSyntheticTraining: true,
        evidenceArtifactIdsJson: [],
        governanceRecordsJson: {
          isPublicCompany: true,
          hasPreferenceShares: false,
          reviewedServicingAuthorized: true,
          directorAuditorCompliant: true,
          statutoryFilingsUpToDate: true,
          approvedWorkingDays: [...new Set(allPostingDates)].sort(),
          eligibleUnencumberedReserve: '5000000.00',
          reserveExcludesEncumbered: true,
        },
        professionalReviewStatus: 'UNVERIFIED_SYNTHETIC',
        reviewStatus: 'APPROVED',
        effectiveFrom: new Date('2017-06-15T00:00:00.000Z'),
        makerId,
        checkerId,
        approvedAt: now,
      },
    });
    return;
  }

  const existingGov = (existing.governanceRecordsJson ?? {}) as Record<string, unknown>;
  const existingDays = Array.isArray(existingGov.approvedWorkingDays)
    ? (existingGov.approvedWorkingDays as string[])
    : [];
  const mergedDays = [...new Set([...existingDays, ...allPostingDates])].sort();
  const nextRate = existing.highestOfferedDepositRatePct && existing.highestOfferedDepositRatePct.gte('11.00')
    ? existing.highestOfferedDepositRatePct
    : new Prisma.Decimal('11.00');

  await prisma.nidhiCompanyApplicabilityProfile.update({
    where: { id: existing.id },
    data: {
      highestOfferedDepositRatePct: nextRate,
      governanceRecordsJson: {
        ...existingGov,
        isPublicCompany: true,
        hasPreferenceShares: false,
        reviewedServicingAuthorized: true,
        directorAuditorCompliant: true,
        statutoryFilingsUpToDate: true,
        approvedWorkingDays: mergedDays,
        eligibleUnencumberedReserve: '5000000.00',
        reserveExcludesEncumbered: true,
      },
    },
  });
}

async function ensureDepositLimitsAndHistory(
  tenantId: string,
  appType: string,
  branchId: string,
  makerId: string,
  checkerId: string,
) {
  const now = new Date();
  const historicalApprovedAt = new Date('2025-01-01T00:00:00.000Z');
  const v1Policy = await prisma.nidhiPolicyVersion.findFirst({
    where: {
      tenantId,
      appType,
      appliesFrom: { lte: now },
      appliesUntil: { gt: now },
      approval: { is: { approvedAt: { lte: now } } },
    },
    orderBy: [{ appliesFrom: 'desc' }, { id: 'desc' }],
  });
  if (!v1Policy) throw new Error('NIDHI_TRIAL_ACTIVE_POLICY_REQUIRED');

  const targetCap = new Prisma.Decimal(TARGET_DEPOSIT_CAP);
  const v1Limits = await prisma.nidhiDepositLimits.findUnique({
    where: { tenantId_appType_policyVersionId: { tenantId, appType, policyVersionId: v1Policy.id } },
  });
  if (!v1Limits) {
    await prisma.nidhiDepositLimits.create({
      data: {
        tenantId,
        appType,
        branchId,
        policyVersionId: v1Policy.id,
        minimumFdMonths: 6,
        minimumRdMonths: 12,
        maximumMonths: 60,
        maximumRate: new Prisma.Decimal('11.500000'),
        maximumDepositLiability: targetCap,
        evidenceHash: digest('TRIAL_V1_DEPOSIT_LIMITS', { policyVersionId: v1Policy.id, cap: TARGET_DEPOSIT_CAP }),
        makerId,
        checkerId,
        approvedAt: now,
      },
    });
  } else if (v1Limits.maximumDepositLiability.lt(targetCap)) {
    const activeRev = await prisma.nidhiDepositPolicyRevision.findFirst({
      where: { tenantId, appType, policyVersionId: v1Policy.id, status: 'ACTIVE', approvedAt: { not: null } },
      orderBy: { revisionNumber: 'desc' },
    });
    if (!activeRev || activeRev.maximumDepositLiability.lt(targetCap)) {
      const latestRev = await prisma.nidhiDepositPolicyRevision.findFirst({
        where: { tenantId, appType, policyVersionId: v1Policy.id },
        orderBy: { revisionNumber: 'desc' },
        select: { revisionNumber: true },
      });
      const revisionNumber = (latestRev?.revisionNumber ?? 0) + 1;
      await prisma.nidhiDepositPolicyRevision.create({
        data: {
          tenantId,
          appType,
          branchId,
          policyVersionId: v1Policy.id,
          revisionNumber,
          status: 'ACTIVE',
          effectiveFrom: new Date('2025-01-01T00:00:00.000Z'),
          effectiveTo: new Date('2036-12-31T00:00:00.000Z'),
          minimumFdMonths: 6,
          minimumRdMonths: 12,
          maximumMonths: 60,
          maximumRate: new Prisma.Decimal('11.500000'),
          maximumDepositLiability: targetCap,
          companyExposureIncludePending: true,
          branchAllocations: [],
          notes: 'Trial data migration deposit capacity revision',
          evidenceHash: digest('TRIAL_DEPOSIT_POLICY_REV', { revisionNumber, cap: TARGET_DEPOSIT_CAP }),
          supersedesId: activeRev?.id ?? null,
          makerId,
          checkerId,
          submittedAt: now,
          reviewedAt: now,
          approvedAt: now,
        },
      });
    }
  }

  let loanPolicyVersion = v1Policy;
  let loanGoldTerms = await prisma.nidhiLendingPolicyTerms.findFirst({
    where: {
      tenantId,
      appType,
      policyVersionId: v1Policy.id,
      collateralClass: 'GOLD',
      approvedAt: { not: null },
    },
  });

  const earliestLoanDate = new Date('2026-04-01T00:00:00.000Z');
  if (v1Policy.appliesFrom > earliestLoanDate || !loanGoldTerms || loanGoldTerms.maxRateSpreadPct.lt('7.50')) {
    let histPolicy = await prisma.nidhiPolicyVersion.findFirst({
      where: { tenantId, appType, versionCode: HIST_POLICY_VERSION_CODE },
    });
    if (!histPolicy) {
      histPolicy = await prisma.nidhiPolicyVersion.create({
        data: {
          tenantId,
          appType,
          versionCode: HIST_POLICY_VERSION_CODE,
          legalEntityRef: v1Policy.legalEntityRef,
          legalRegime: v1Policy.legalRegime,
          sourceRegister: v1Policy.sourceRegister as Prisma.InputJsonValue,
          appliesFrom: historicalApprovedAt,
          appliesUntil: v1Policy.appliesFrom,
          evidenceHash: digest(HIST_POLICY_VERSION_CODE, {
            from: historicalApprovedAt.toISOString(),
            until: v1Policy.appliesFrom.toISOString(),
          }),
          makerId,
          makerBranchId: branchId,
        },
      });
    }

    const existingHistApproval = await prisma.nidhiPolicyApproval.findUnique({
      where: { tenantId_appType_versionId: { tenantId, appType, versionId: histPolicy.id } },
    });
    if (!existingHistApproval) {
      await prisma.nidhiPolicyApproval.create({
        data: {
          tenantId,
          appType,
          versionId: histPolicy.id,
          signedEvidenceHash: histPolicy.evidenceHash,
          checkerId,
          checkerBranchId: branchId,
          approvedAt: historicalApprovedAt,
        },
      });
    }

    let histGoldTerms = await prisma.nidhiLendingPolicyTerms.findFirst({
      where: { tenantId, appType, policyVersionId: histPolicy.id, collateralClass: 'GOLD' },
    });
    if (!histGoldTerms) {
      histGoldTerms = await prisma.nidhiLendingPolicyTerms.create({
        data: {
          tenantId,
          appType,
          policyVersionId: histPolicy.id,
          collateralClass: 'GOLD',
          maxLtvPct: new Prisma.Decimal('75.00'),
          maxTenureMonths: 12,
          maxRateSpreadPct: new Prisma.Decimal('7.50'),
          memberExposureCap: new Prisma.Decimal('500000.00'),
          maxValuationAgeDays: 30,
          requireFirstNamedJointHolder: true,
          evidenceHash: digest('TRIAL_HIST_GOLD_TERMS', { policyVersionId: histPolicy.id, spread: '7.50' }),
          makerId,
          checkerId,
          approvedAt: historicalApprovedAt,
        },
      });
    }

    const existingHistLimits = await prisma.nidhiDepositLimits.findUnique({
      where: { tenantId_appType_policyVersionId: { tenantId, appType, policyVersionId: histPolicy.id } },
    });
    if (!existingHistLimits) {
      await prisma.nidhiDepositLimits.create({
        data: {
          tenantId,
          appType,
          branchId,
          policyVersionId: histPolicy.id,
          minimumFdMonths: 6,
          minimumRdMonths: 12,
          maximumMonths: 60,
          maximumRate: new Prisma.Decimal('11.500000'),
          maximumDepositLiability: targetCap,
          evidenceHash: digest('TRIAL_HIST_DEPOSIT_LIMITS', { policyVersionId: histPolicy.id, cap: TARGET_DEPOSIT_CAP }),
          makerId,
          checkerId,
          approvedAt: now,
        },
      });
    }

    loanPolicyVersion = histPolicy;
    loanGoldTerms = histGoldTerms;
  }

  return { v1Policy, loanPolicyVersion, loanGoldTerms, historicalApprovedAt };
}

async function main() {
  loadEnvDefaults();
  if (process.env.NODE_ENV === 'production') {
    throw new Error('NIDHI_TRIAL_MIGRATION_PROHIBITED_IN_PRODUCTION');
  }
  const edition = getNidhiEdition();
  if (!edition) {
    throw new Error('NIDHI_CORE_EDITION_ENV_REQUIRED');
  }
  const schemaName = assertSandboxDatabaseUrl(process.env.DATABASE_URL);
  const { matrix, sha256: expectedMatrixHash } = buildSandboxLedgerMatrixSummary();
  if (process.env.NIDHI_SANDBOX_LEDGER_MATRIX_SHA256 !== expectedMatrixHash) {
    throw new Error(
      `NIDHI_LEDGER_MATRIX_UNAPPROVED: set NIDHI_SANDBOX_LEDGER_MATRIX_SHA256="${expectedMatrixHash}" in .env.nidhi`,
    );
  }

  const tenantId = edition.tenantId;
  const appType = NIDHI_APP_TYPE;
  const { branch, makerActor, checkerActor } = await resolveBranchAndActors(tenantId, appType);
  const scope = { tenantId, appType, branchId: branch.id };
  const today = formatBusinessDate(new Date());
  const validUntil = new Date(Date.now() + 7 * 86_400_000);
  const allPostingDates = [
    today,
    ...TRIAL_MEMBERS.map((m) => m.joinedOn),
    ...FD_SPECS.map((s) => s.openedOn),
    ...RD_SPECS.map((s) => s.openedOn),
    ...LOAN_SPECS.map((s) => s.startDate),
  ];

  // 1. Ensure 18-account COA, open periods, settlement bank statement, profile, policy & limits
  await prisma.$transaction((tx) => ensureNidhiSandboxCoaAndPeriodInTx(tx, tenantId, appType));
  await ensureOpenPeriods(tenantId, appType, today);
  const { statement: trialBankStatement } = await ensureSettlementBankAndStatement(
    tenantId,
    appType,
    branch.id,
    checkerActor.userId,
  );
  await ensureCompanyProfile(tenantId, appType, makerActor.userId, checkerActor.userId, allPostingDates);
  const { v1Policy, loanPolicyVersion, loanGoldTerms, historicalApprovedAt } = await ensureDepositLimitsAndHistory(
    tenantId,
    appType,
    branch.id,
    makerActor.userId,
    checkerActor.userId,
  );

  const ensureDecision = async (
    command: Parameters<typeof recordSandboxPolicyDecision>[1]['command'],
    subjectRef: string,
    decisionRef: string,
    existingObligation = true,
  ) => {
    const existing = await prisma.nidhiPolicyDecision.findFirst({
      where: { ...scope, command, subjectRef, decisionRef },
    });
    if (existing) return existing;

    const requiredRules = commandRules[command] as readonly string[];
    const scopedRules = Object.fromEntries(requiredRules.map((rule) => [rule, 'PASS' as const]));
    const saved = await recordSandboxPolicyDecision(makerActor, {
      decisionRef,
      command,
      subjectRef,
      facts: {
        ...scope,
        subjectId: subjectRef,
        ref: `facts-${decisionRef.slice(0, 24)}`,
        command,
        policyVersionId: v1Policy.id,
        observedAt: new Date(Date.now() - 60_000),
        validUntil,
        existingObligation,
        rules: scopedRules,
      },
    });
    const statEval = await evaluateStatutoryCompliance(makerActor, {
      command,
      subjectRef,
      stage: 'EXECUTE',
      existingObligation,
    });
    await prisma.$transaction((tx) =>
      persistEvaluationSnapshotInTx(tx, {
        actor: makerActor,
        evaluation: statEval,
        policyDecisionId: saved.id,
        payloadHash: digest('TRIAL_DECISION_SNAPSHOT', { command, subjectRef, decisionRef }),
        stage: 'EXECUTE',
        subjectRef,
        makerId: makerActor.userId,
        checkerId: checkerActor.userId,
      }),
    );
    return saved;
  };

  const ensureBankLine = async (
    reference: string,
    dateStr: string,
    debit: string,
    credit: string,
    description: string,
  ) => {
    const existing = await prisma.bankStatementLine.findFirst({
      where: { statementId: trialBankStatement.id, reference },
    });
    if (existing) return existing;
    return prisma.bankStatementLine.create({
      data: {
        statementId: trialBankStatement.id,
        postingDate: new Date(`${dateStr}T00:00:00.000Z`),
        reference,
        description,
        debit,
        credit,
      },
    });
  };

  // 2. Ensure Rule 13(6)-compliant FD & RD schemes (and retire legacy non-compliant FD draft if present)
  const ensureScheme = async (
    code: string,
    kind: 'FD' | 'RD',
    terms: Parameters<typeof proposeNidhiDepositProduct>[1]['terms'],
  ) => {
    let ver = await prisma.nidhiDepositProductVersion.findFirst({
      where: { ...scope, product: { code }, versionCode: 'v1' },
    });
    if (!ver) {
      ver = await proposeNidhiDepositProduct(makerActor, {
        code,
        kind,
        versionCode: 'v1',
        effectiveFrom: '2025-01-01',
        effectiveTo: '2030-01-01',
        evidenceHash: digest('TRIAL_SCHEME', { code, kind }),
        terms,
      });
    }
    if (!ver.approvedAt) {
      const dec = await ensureDecision(
        'publishDepositProduct',
        ver.id,
        depositProductIntent(makerActor, ver, code, kind),
      );
      await approveNidhiDepositProduct(checkerActor, ver.id, dec.id);
    }
  };

  await ensureScheme(FD_SCHEME_CODE, 'FD', {
    currency: 'INR',
    monthEnd: 'CLAMP',
    rounding: 'HALF_UP',
    graceDays: 5,
    calculation: 'SIMPLE_ACTUAL_365',
    payoutFrequency: 'MONTHLY',
    contributionFrequency: 'LUMP_SUM',
    firstContribution: 'OPENING',
    partialContributions: false,
    earlyContributions: false,
    lateContributions: false,
    autoRenewOptIn: false,
    lateFeeRatePct: '0.000000',
    amountIncrement: '100.00',
    minimumAmount: '1000.00',
    maximumAmount: '5000000.00',
    minimumMonths: 12,
    maximumMonths: 60,
    allowedTenures: [12, 24, 36],
    maturityInstructionDefault: 'PAYOUT_TO_BANK',
    closurePolicyRef: 'cls-rule-13-6',
    taxPolicyRef: 'tax-policy-v1',
    disclosureVersionRef: 'disc-v1',
    calendar: {
      version: 'cal-1',
      holidays: [],
      maturityShift: 'NEXT_WORKING_DAY',
      nonWorkingWeekdays: [],
      contributionHolidays: 'INCLUDE',
    },
    rateBands: [
      { minMonths: 12, maxMonths: 60, minAmount: '1000.00', maxAmount: '5000000.00', annualRate: '10.250000' },
    ],
    settlementPolicy: {
      evidenceHash: '0'.repeat(64),
      taxTreatment: 'SYNTHETIC_NO_WITHHOLDING',
      prematureClosure: {
        minLockInMonths: 3,
        noInterestBeforeMonths: 6,
        penaltyRateReductionPct: '2.000000',
        elapsedRates: [
          { fromMonths: 6, toMonths: 9, annualRate: '7.650000' },
          { fromMonths: 10, toMonths: 12, annualRate: '8.250000' },
          { fromMonths: 13, toMonths: 60, annualRate: '8.250000' },
        ],
      },
    },
  });

  await ensureScheme(RD_SCHEME_CODE, 'RD', {
    currency: 'INR',
    monthEnd: 'CLAMP',
    rounding: 'HALF_UP',
    graceDays: 5,
    calculation: 'SIMPLE_ACTUAL_365',
    payoutFrequency: 'MATURITY',
    contributionFrequency: 'MONTHLY',
    firstContribution: 'OPENING',
    partialContributions: true,
    earlyContributions: true,
    lateContributions: true,
    autoRenewOptIn: false,
    lateFeeRatePct: '0.000000',
    amountIncrement: '100.00',
    minimumAmount: '100.00',
    maximumAmount: '100000.00',
    minimumMonths: 12,
    maximumMonths: 36,
    allowedTenures: [12, 24, 36],
    maturityInstructionDefault: 'PAYOUT_TO_BANK',
    closurePolicyRef: 'cls-rule-13-6',
    taxPolicyRef: 'tax-policy-v1',
    disclosureVersionRef: 'disc-v1',
    calendar: {
      version: 'cal-1',
      holidays: [],
      maturityShift: 'NEXT_WORKING_DAY',
      nonWorkingWeekdays: [],
      contributionHolidays: 'INCLUDE',
    },
    rateBands: [
      { minMonths: 12, maxMonths: 12, minAmount: '100.00', maxAmount: '100000.00', annualRate: '9.000000' },
      { minMonths: 24, maxMonths: 24, minAmount: '100.00', maxAmount: '100000.00', annualRate: '10.000000' },
      { minMonths: 36, maxMonths: 36, minAmount: '100.00', maxAmount: '100000.00', annualRate: '11.000000' },
    ],
    settlementPolicy: {
      evidenceHash: '0'.repeat(64),
      taxTreatment: 'SYNTHETIC_NO_WITHHOLDING',
      prematureClosure: {
        minLockInMonths: 3,
        noInterestBeforeMonths: 6,
        penaltyRateReductionPct: '2.000000',
        elapsedRates: [
          { fromMonths: 6, toMonths: 12, annualRate: '7.000000' },
          { fromMonths: 13, toMonths: 36, annualRate: '8.000000' },
        ],
      },
    },
  });

  const legacyFdVer = await prisma.nidhiDepositProductVersion.findFirst({
    where: { ...scope, product: { code: LEGACY_FD_SCHEME_CODE }, versionCode: 'v1' },
  });
  if (legacyFdVer && !(await isDepositProductVersionRetiredInTx(prisma, tenantId, legacyFdVer.id))) {
    const ret = await proposeDepositProductRetirement(makerActor, {
      versionId: legacyFdVer.id,
      effectiveFrom: '2025-01-01',
      reason: `Superseded by Rule 13(6)-compliant ${FD_SCHEME_CODE}`,
      evidenceHash: digest('RETIRE_LEGACY_FD', { versionId: legacyFdVer.id }),
    });
    await approveDepositProductRetirement(checkerActor, ret.approvalId);
  }

  // 3. Upsert 15 synthetic members with verified KYC + nominees
  const policy = await loadOnboardingPolicy(prisma, scope);
  if (!policy) throw new Error('ONBOARDING_POLICY_MISSING');
  const preparedPng = await prepareEncryptedEvidence(SYNTHETIC_PNG, 'image/png');
  const submittedAt = new Date(Date.now() - 7_200_000);
  const verifiedAt = new Date(Date.now() - 3_600_000);

  const memberByNo = new Map<string, { id: string; memberNumber: string; customerId: string; shareCount: number }>();
  for (const spec of TRIAL_MEMBERS) {
    const customerCode = `TRIAL-CIF-${String(spec.seq).padStart(3, '0')}`;
    const memberNumber = `TRIAL-MEM-${String(spec.seq).padStart(3, '0')}`;
    const caseRef = `TRIAL-APP-${String(spec.seq).padStart(3, '0')}`;

    const existingCustomer = await prisma.customer.findUnique({
      where: { tenantId_customerCode: { tenantId, customerCode } },
    });
    const customer = existingCustomer
      ? await prisma.customer.update({
          where: { id: existingCustomer.id },
          data: { status: 'active', deletedAt: null },
        })
      : await prisma.customer.create({
          data: {
            tenantId,
            appType,
            branchId: branch.id,
            customerCode,
            name: spec.name,
            phone: spec.phone,
            address: spec.address,
            aadharNumber: `XXXX-XXXX-${spec.aadhaarLast4}`,
            pan: spec.panMasked,
            kycStatus: 'pending',
            status: 'active',
            notes: 'Synthetic trial dataset member (zero real PII).',
          },
        });

    const member = await prisma.nidhiMemberProfile.upsert({
      where: { customerId: customer.id },
      update: {
        memberNumber,
        membershipStatus: 'approved',
        checkerId: checkerActor.userId,
        joinedAt: new Date(`${spec.joinedOn}T00:00:00.000Z`),
      },
      create: {
        ...scope,
        customerId: customer.id,
        memberNumber,
        membershipStatus: 'approved',
        dateOfBirth: new Date('1990-01-01T00:00:00.000Z'),
        evidenceHash: digest('TRIAL_MEMBER_PROFILE', { memberNumber, customerCode }),
        makerId: makerActor.userId,
        checkerId: checkerActor.userId,
        joinedAt: new Date(`${spec.joinedOn}T00:00:00.000Z`),
      },
    });
    memberByNo.set(memberNumber, { id: member.id, memberNumber, customerId: customer.id, shareCount: spec.shareCount });

    const last4Match = (customer.aadharNumber ?? '').replace(/\D/g, '').slice(-4);
    const aadhaarLast4 = /^\d{4}$/.test(last4Match) ? last4Match : spec.aadhaarLast4;

    await prisma.$transaction(async (tx) => {
      await tx.nidhiOnboardingCase.updateMany({
        where: {
          ...scope,
          customerId: customer.id,
          caseRef: { not: caseRef },
          kind: { in: ['CHANGE', 'KYC_RENEWAL'] },
          stage: { notIn: ['ADMITTED', 'CANCELLED', 'REJECTED'] },
        },
        data: { stage: 'CANCELLED', activeCustomerId: null },
      });

      let onboardingCase = await tx.nidhiOnboardingCase.findFirst({ where: { ...scope, caseRef } });
      if (!onboardingCase) {
        onboardingCase = await tx.nidhiOnboardingCase.create({
          data: {
            ...scope,
            caseRef,
            kind: 'ADMISSION',
            stage: 'ADMITTED',
            activeCustomerId: null,
            customerId: customer.id,
            memberId: member.id,
            makerId: makerActor.userId,
            personName: customer.name,
            revisionNo: 1,
            version: 3,
          },
        });
      } else {
        onboardingCase = await tx.nidhiOnboardingCase.update({
          where: { id: onboardingCase.id },
          data: {
            kind: 'ADMISSION',
            stage: 'ADMITTED',
            revisionNo: 1,
            activeCustomerId: null,
            customerId: customer.id,
            memberId: member.id,
          },
        });
      }

      let rev = await tx.nidhiOnboardingRevision.findFirst({ where: { caseId: onboardingCase.id, number: 1 } });
      const existingData = (rev?.data ?? {}) as Record<string, unknown>;
      const personalData = (existingData.personal ?? {}) as Record<string, unknown>;
      const revData = {
        ...existingData,
        personal: { ...personalData, name: customer.name, birthDate: '1990-01-01', applicantType: 'individual' },
        contact: existingData.contact ?? {
          phone: customer.phone ?? '',
          email: '',
          address: customer.address ?? '',
          city: '',
          region: 'Tamil Nadu',
          postalCode: '',
          correspondence: '',
        },
        membership: { ...((existingData.membership ?? {}) as Record<string, unknown>), acknowledgedTermsId: policy.termsId },
      };

      if (rev) {
        if (!rev.submittedAt) {
          rev = await tx.nidhiOnboardingRevision.update({
            where: { id: rev.id },
            data: {
              policyId: policy.id,
              policyDigest: policy.digest,
              termsId: policy.termsId,
              data: revData,
            },
          });
        }
      } else {
        rev = await tx.nidhiOnboardingRevision.create({
          data: {
            caseId: onboardingCase.id,
            number: 1,
            policyId: policy.id,
            policyDigest: policy.digest,
            termsId: policy.termsId,
            data: revData,
            submittedAt: null,
            submittedBy: null,
            snapshotDigest: digest('TRIAL_KYC_REV', { memberNumber }),
          },
        });
      }

      const existingDoc = await tx.nidhiOnboardingDocument.findFirst({
        where: { revisionId: rev.id, requirement: 'identity' },
      });
      if (!existingDoc) {
        const storedEv = await storeEncryptedEvidenceInTx(
          tx,
          {
            ...scope,
            category: 'KYC',
            subjectRef: onboardingCase.id,
            revision: 'trial-kyc-001',
          },
          makerActor.userId,
          preparedPng,
        );
        await tx.nidhiOnboardingDocument.create({
          data: {
            revisionId: rev.id,
            requirement: 'identity',
            documentType: 'AADHAAR_LAST4',
            reference: encryptField(aadhaarLast4),
            expiresOn: null,
            evidenceId: storedEv.id,
            evidenceDigest: storedEv.checksumSha256,
            evidenceVersion: 'trial-kyc-001',
            fileName: 'TRIAL-KYC-ID.png',
            scanner: preparedPng.scanner,
            scannedAt: verifiedAt,
          },
        });
      }

      if (!rev.submittedAt) {
        rev = await tx.nidhiOnboardingRevision.update({
          where: { id: rev.id },
          data: { submittedAt, submittedBy: makerActor.userId },
        });
      }

      const existingEv = await tx.nidhiOnboardingEvent.findFirst({
        where: { caseId: onboardingCase.id, action: 'KYC_VERIFIED', actorId: checkerActor.userId },
        orderBy: { createdAt: 'desc' },
      });
      const kycEventTime = existingEv?.createdAt ?? verifiedAt;
      if (!existingEv) {
        await tx.nidhiOnboardingEvent.create({
          data: {
            caseId: onboardingCase.id,
            revisionId: rev.id,
            action: 'KYC_VERIFIED',
            actorId: checkerActor.userId,
            actorRole: checkerActor.role,
            createdAt: kycEventTime,
            detail: { outcome: 'verify', remarks: 'Synthetic trial data migration KYC evidence.' },
          },
        });
      }

      await tx.customer.update({
        where: { id: customer.id },
        data: {
          kycStatus: 'verified',
          kycMethod: 'manual_onboarding_review',
          kycVerifiedAt: kycEventTime,
          kycVerifiedById: checkerActor.userId,
        },
      });

      const existingNom = await tx.nidhiMemberNominee.findFirst({
        where: { ...scope, memberProfileId: member.id },
        orderBy: { createdAt: 'asc' },
      });
      if (existingNom) {
        await tx.nidhiMemberNominee.update({
          where: { id: existingNom.id },
          data: {
            status: 'VERIFIED',
            effectiveFrom: historicalApprovedAt,
            checkerId: checkerActor.userId,
            verifiedAt: kycEventTime,
            reviewedById: checkerActor.userId,
            reviewedAt: kycEventTime,
          },
        });
      } else {
        await tx.nidhiMemberNominee.create({
          data: {
            ...scope,
            memberProfileId: member.id,
            revision: 'trial-r1',
            revisionNumber: 1,
            status: 'VERIFIED',
            scopeType: 'MEMBER',
            nomineeNumber: 1,
            nomineeName: spec.nomineeName,
            relationship: spec.nomineeRelation,
            sharePct: new Prisma.Decimal('100.00'),
            nomineeRef: `${memberNumber}-NOM-1`,
            onboardingCaseId: onboardingCase.id,
            effectiveFrom: historicalApprovedAt,
            evidenceHash: digest('TRIAL_NOMINEE', { memberNumber }),
            makerId: makerActor.userId,
            checkerId: checkerActor.userId,
            verifiedAt: kycEventTime,
            reviewedById: checkerActor.userId,
            reviewedAt: kycEventTime,
          },
        });
      }
    });

    await requireCurrentOnboardingKyc(prisma, scope, customer.id);
  }

  // 4. Allot equity shares & issue share certificates
  for (const spec of TRIAL_MEMBERS) {
    const memberNumber = `TRIAL-MEM-${String(spec.seq).padStart(3, '0')}`;
    const member = memberByNo.get(memberNumber)!;
    const shareKey = `trial-share-app-${spec.seq}`;
    const certSerial = `CERT-TRIAL-${String(spec.seq).padStart(3, '0')}`;

    let app = await prisma.nidhiShareApplication.findUnique({
      where: { tenantId_appType_branchId_idempotencyKey: { ...scope, idempotencyKey: shareKey } },
    });
    if (!app) {
      app = await requestNidhiShares(makerActor, {
        memberId: member.id,
        shareCount: spec.shareCount,
        idempotencyKey: shareKey,
      });
    } else if (!app.subscriptionEventId && !app.nominalValue.eq('10.00')) {
      app = await prisma.nidhiShareApplication.update({
        where: { id: app.id },
        data: {
          nominalValue: new Prisma.Decimal('10.00'),
          totalAmount: new Prisma.Decimal((spec.shareCount * 10).toFixed(2)),
        },
      });
    }

    if (!app.subscriptionEventId) {
      const subDraft = shareSubscriptionDraft(app, today);
      const dec = await ensureDecision('allotShares', subDraft.subjectRef, nidhiPostingIntentRef(makerActor, matrix, subDraft));
      const line = await ensureBankLine(subDraft.sourceRef, today, '0.00', app.totalAmount.toFixed(2), `Share subscription ${memberNumber}`);
      await postNidhiShareSubscription(checkerActor, matrix, app.id, today, dec.id, line.id);
      app = await prisma.nidhiShareApplication.findUniqueOrThrow({ where: { id: app.id } });
    }

    let allotment = await prisma.nidhiShareAllotment.findUnique({ where: { applicationId: app.id } });
    if (!allotment) {
      const resolution = digest('TRIAL_SHARE_ALLOTMENT', { memberNumber, shareKey });
      const allotDraft = shareAllotmentDraft(app, today, resolution);
      const dec = await ensureDecision('allotShares', allotDraft.subjectRef, nidhiPostingIntentRef(makerActor, matrix, allotDraft));
      allotment = await allotNidhiShares(checkerActor, matrix, app.id, today, resolution, dec.id);
    }

    const existingCert = await prisma.nidhiShareCertificate.findFirst({ where: { ...scope, allotmentId: allotment.id } });
    if (!existingCert) {
      await issueOrReprintNidhiShareCertificate(checkerActor, {
        allotmentId: allotment.id,
        serialNumber: certSerial,
        templateVersion: 'CERT-TRIAL-V1',
      });
    }
  }

  // 5. Create (if missing) & activate 3 FDs and 4 RDs via canonical deposit services
  const ensureDraftDepositAccount = async (
    spec: { memberNumber: string; accNum: string; reqKey: string; openedOn: string; tenureMonths: number; amount: string },
    productCode: string,
    kind: 'FD' | 'RD',
  ) => {
    const member = memberByNo.get(spec.memberNumber)!;
    let account = await prisma.nidhiDepositAccount.findFirst({
      where: { ...scope, requestKey: spec.reqKey },
    });
    if (account?.status === 'active') return account;

    const q = await quoteNidhiDeposit(makerActor, productCode, {
      openedOn: spec.openedOn,
      tenureMonths: spec.tenureMonths,
      amount: spec.amount,
    });
    const evHash = digest(`TRIAL_${kind}_APP`, spec);

    if (!account) {
      const openedOn = sandboxLedgerBusinessDay(spec.openedOn);
      account = await prisma.$transaction(async (tx) => {
        const { shares, termsId } = await requireNidhiDepositShareEligibility(tx, makerActor, member.id, kind);
        const nom = await tx.nidhiMemberNominee.findFirst({
          where: {
            ...scope,
            memberProfileId: member.id,
            verifiedAt: { not: null },
            status: { notIn: ['SUPERSEDED', 'RETURNED', 'REJECTED'] },
            effectiveFrom: { lte: openedOn },
            scopeType: 'MEMBER',
          },
          orderBy: [{ effectiveFrom: 'desc' }, { nomineeNumber: 'asc' }],
          select: { revision: true },
        });
        if (!nom) throw new Error('NIDHI_DEPOSIT_VERIFIED_NOMINEE_REQUIRED');

        return tx.nidhiDepositAccount.create({
          data: {
            ...scope,
            memberProfileId: member.id,
            productVersionId: q.versionId,
            shareTermsId: termsId,
            eligibleShareCount: shares,
            nomineeRevision: nom.revision,
            accountNumber: spec.accNum,
            requestKey: spec.reqKey,
            kind,
            status: 'draft',
            openedOn,
            maturityDate: depositCalendarDay(q.quote.maturityDate),
            tenureMonths: spec.tenureMonths,
            contractedAmount: spec.amount,
            annualRate: q.quote.annualRate,
            quoteHash: q.quoteHash,
            evidenceHash: evHash,
            makerId: makerActor.userId,
          },
        });
      });
    }

    if (account.status === 'draft') {
      account = await applyNidhiDepositAccount(makerActor, {
        requestKey: spec.reqKey,
        memberId: member.id,
        productCode,
        openedOn: spec.openedOn,
        amount: spec.amount,
        tenureMonths: spec.tenureMonths,
        quoteHash: q.quoteHash,
        evidenceHash: evHash,
      });
    }
    return account;
  };

  for (const spec of FD_SPECS) {
    let account = await ensureDraftDepositAccount(spec, FD_SCHEME_CODE, 'FD');
    if (account.status === 'active') continue;

    if (account.status === 'approval_pending') {
      const dec = await ensureDecision('openDeposit', account.id, depositAccountAdmissionIntent(makerActor, account));
      account = await approveNidhiDepositAccount(checkerActor, account.id, dec.id);
    }
    if (account.status === 'funding_pending') {
      const fDraft = fixedDepositFundingDraft(account);
      const dec = await ensureDecision('openDeposit', account.id, nidhiPostingIntentRef(makerActor, matrix, fDraft));
      const line = await ensureBankLine(fDraft.sourceRef, spec.openedOn, '0.00', account.contractedAmount.toFixed(2), `FD funding ${spec.accNum}`);
      await fundNidhiFixedDeposit(checkerActor, matrix, account.id, dec.id, line.id);
    }
  }

  for (const spec of RD_SPECS) {
    let account = await ensureDraftDepositAccount(spec, RD_SCHEME_CODE, 'RD');
    if (account.status === 'active') continue;

    if (account.status === 'approval_pending') {
      const dec = await ensureDecision('openDeposit', account.id, depositAccountAdmissionIntent(makerActor, account));
      account = await approveNidhiDepositAccount(checkerActor, account.id, dec.id);
    }
    if (account.status === 'funding_pending') {
      const firstInst = await prisma.nidhiDepositInstallment.findFirstOrThrow({
        where: { accountId: account.id },
        orderBy: { sequence: 'asc' },
      });
      const receipt = {
        accountId: account.id,
        requestKey: `${spec.reqKey}-inst-1`,
        valueDate: spec.openedOn,
        amount: spec.amount,
        mode: 'BRANCH_CASH' as const,
      };
      const rDraft = recurringDraft(receipt, [{ installmentId: firstInst.id, amount: spec.amount }]);
      const dec = await ensureDecision('acceptDeposit', account.id, nidhiPostingIntentRef(makerActor, matrix, rDraft));
      await prisma.$transaction(
        (tx) => postNidhiRecurringReceiptInTx(tx, checkerActor, matrix, receipt, dec.id),
        { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
      );
    }
  }

  // 6. Sanction & fund 5 gold-backed secured loans
  for (const spec of LOAN_SPECS) {
    const member = memberByNo.get(spec.memberNumber)!;
    const draftAppKey = `nidhi_loan_draft:${branch.id}:${spec.draftKey}`;
    const existingLoan = await prisma.loan.findUnique({
      where: { tenantId_loanCode: { tenantId, loanCode: spec.loanCode } },
    });
    if (existingLoan) {
      const existingSl = await prisma.nidhiSecuredLoan.findUnique({ where: { loanId: existingLoan.id } });
      if (existingSl?.fundingEventId) {
        await prisma.appSetting.deleteMany({ where: { tenantId, key: draftAppKey } });
        continue;
      }
    }

    const startDate = new Date(`${spec.startDate}T00:00:00.000Z`);
    const principalNum = Number(spec.principal);
    const assessedValue = Math.ceil(principalNum / 0.70).toFixed(2);
    const grossGrams = (principalNum / 5000).toFixed(3);
    const netGrams = ((principalNum / 5000) * 0.95).toFixed(3);
    const placeholderCode = `GL-COL-${spec.loanCode}`;

    let placeholderLoan = await prisma.loan.findUnique({
      where: { tenantId_loanCode: { tenantId, loanCode: placeholderCode } },
    });
    if (!placeholderLoan) {
      placeholderLoan = await prisma.loan.create({
        data: {
          tenantId,
          appType,
          branchId: branch.id,
          customerId: member.customerId,
          loanCode: placeholderCode,
          loanType: 'gold',
          isSecured: true,
          principal: new Prisma.Decimal('0.00'),
          outstandingPrincipal: new Prisma.Decimal('0.00'),
          deduction: 0,
          disbursed: new Prisma.Decimal('0.00'),
          totalPayable: new Prisma.Decimal('0.00'),
          frequency: 'monthly',
          tenure: spec.tenureMonths,
          totalInstalments: spec.tenureMonths,
          perInstalment: new Prisma.Decimal('0.00'),
          interestRate: new Prisma.Decimal(spec.annualRatePct.toFixed(2)),
          penaltyRate: 0,
          startDate,
          status: 'pending_appraisal',
        },
      });
    }

    let goldCollat = await prisma.goldLoanCollateral.findUnique({ where: { loanId: placeholderLoan.id } });
    if (!goldCollat) {
      goldCollat = await prisma.goldLoanCollateral.create({
        data: {
          tenantId,
          branchId: branch.id,
          loanId: placeholderLoan.id,
          customerId: member.customerId,
          packetNo: `PKT-${spec.loanCode}`,
          ornamentDescription: 'Synthetic trial pledged gold collateral',
          grossWeightGrams: new Prisma.Decimal(grossGrams),
          netWeightGrams: new Prisma.Decimal(netGrams),
          purityKarat: '22K',
          assessedValue: new Prisma.Decimal(assessedValue),
          valuationDate: startDate,
          releaseStatus: 'pledged',
        },
      });
    }

    const sancInput = {
      loanCode: spec.loanCode,
      customerId: member.customerId,
      collateralClass: 'GOLD' as const,
      collateralId: goldCollat.id,
      requestedPrincipal: spec.principal,
      tenureMonths: spec.tenureMonths,
      annualRatePct: spec.annualRatePct,
      startDate,
      lendingTermsId: loanGoldTerms.id,
      policyVersionId: loanPolicyVersion.id,
    };

    const sancIntent = buildNidhiLoanSanctionIntent(makerActor, sancInput);
    const sancDec = await ensureDecision('sanctionSecuredLoan', spec.loanCode, sancIntent, false);
    const createdLoan = await runNidhiLedgerTransaction((tx) =>
      sanctionNidhiSecuredLoanInTx(tx, checkerActor, { ...sancInput, decisionId: sancDec.id }),
    );

    const fundingSourceRef = `trial-loan-fund-${createdLoan.id}`;
    const fundingDraft = buildNidhiLoanFundingDraft(makerActor, matrix, {
      sourceRef: fundingSourceRef,
      sequence: 1,
      businessDate: spec.startDate,
      loanId: createdLoan.id,
      principal: spec.principal,
    });
    const disbLine = await ensureBankLine(
      fundingDraft.draft.sourceRef,
      spec.startDate,
      spec.principal,
      '0.00',
      `Loan disbursement ${spec.loanCode}`,
    );
    const fundingApproval = buildNidhiLoanFundingApprovalIntent(makerActor, {
      loanId: createdLoan.id,
      loanCode: createdLoan.loanCode,
      principal: spec.principal,
      collateralClass: 'GOLD',
      collateralId: goldCollat.id,
      sanctionDecisionId: sancDec.id,
      settlementLineId: disbLine.id,
      businessDate: spec.startDate,
    });
    const fundingApprovalDec = await ensureDecision('fundSecuredLoan', createdLoan.id, fundingApproval);
    const fundingLedgerDec = await ensureDecision('fundSecuredLoan', createdLoan.id, fundingDraft.intentReference);
    await runNidhiLedgerTransaction((tx) =>
      fundNidhiSecuredLoanInTx(tx, checkerActor, matrix, {
        loanId: createdLoan.id,
        sourceRef: fundingSourceRef,
        sequence: 1,
        businessDate: spec.startDate,
        fundingDecisionId: fundingApprovalDec.id,
        ledgerDecisionId: fundingLedgerDec.id,
        settlementLineId: disbLine.id,
      }),
    );

    await prisma.appSetting.deleteMany({ where: { tenantId, key: draftAppKey } });
  }

  // 7. Reconcile & report
  const [members, activeFDs, activeRDs, depositAgg, activeLoans, shareAllotments, shareCertificates, glRows] =
    await Promise.all([
      prisma.nidhiMemberProfile.count({
        where: { ...scope, membershipStatus: 'approved', customer: { ...scope, status: 'active', deletedAt: null } },
      }),
      prisma.nidhiDepositAccount.count({ where: { ...scope, kind: 'FD', status: 'active' } }),
      prisma.nidhiDepositAccount.count({ where: { ...scope, kind: 'RD', status: 'active' } }),
      prisma.nidhiDepositAccount.aggregate({
        where: { ...scope, status: 'active' },
        _sum: { contractedAmount: true },
      }),
      prisma.loan.findMany({
        where: { ...scope, status: 'active', deletedAt: null },
        select: { principal: true },
      }),
      prisma.nidhiShareAllotment.count({ where: scope }),
      prisma.nidhiShareCertificate.count({ where: scope }),
      prisma.$queryRaw<Array<{ dr: unknown; cr: unknown; lineCount: bigint }>>`
        SELECT COALESCE(SUM(jl.debit), 0) AS dr, COALESCE(SUM(jl.credit), 0) AS cr, COUNT(*) AS lineCount
        FROM journal_lines jl
        INNER JOIN journal_entries je ON je.id = jl.entry_id
        WHERE je.tenant_id = ${tenantId}
      `,
    ]);

  const dr = new Prisma.Decimal(String(glRows[0]?.dr ?? 0));
  const cr = new Prisma.Decimal(String(glRows[0]?.cr ?? 0));
  const glBalanced = dr.eq(cr) && dr.gt(0);
  const loanOutstanding = activeLoans.reduce((sum, l) => sum.plus(l.principal), new Prisma.Decimal('0.00'));

  console.log(JSON.stringify({
    schemaName,
    tenantId,
    branchCode: branch.code,
    members,
    activeFDs,
    activeRDs,
    depositLiability: depositAgg._sum.contractedAmount?.toFixed(2) ?? '0.00',
    activeLoans: activeLoans.length,
    loanOutstanding: loanOutstanding.toFixed(2),
    shareAllotments,
    shareCertificates,
    glBalanced,
    totalDebit: dr.toFixed(2),
    totalCredit: cr.toFixed(2),
    journalLineCount: Number(glRows[0]?.lineCount ?? 0),
  }, null, 2));

  if (!glBalanced) {
    throw new Error('NIDHI_TRIAL_GL_UNBALANCED');
  }
}

main()
  .catch((err: unknown) => {
    console.error('[NIDHI_TRIAL_MIGRATION_FAILED]', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
