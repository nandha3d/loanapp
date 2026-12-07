import type { Prisma } from '@prisma/client';
import { nidhiPostingMatrixHash, type NidhiPostingMatrix } from '@/lib/accounting/nidhiPostingPlan';
import { defaultNormalSide, type AccountClass } from '@/lib/accounting/enums';
import prisma from '@/lib/db';
import {
  getNidhiEdition,
  isNidhiStaffScope,
  NIDHI_APP_TYPE,
  NIDHI_PRODUCT_NAME,
} from '@/lib/nidhi/edition';
import { sandboxPolicyReviewerRole } from '@/lib/nidhi/policyStore';
import { normalizeModuleList } from '@/types/modules';

export type NidhiCoaSpec = {
  postingKey: keyof NidhiPostingMatrix['accounts'];
  code: string;
  name: string;
  classType: AccountClass;
  subType: string;
  isCash?: boolean;
};

export const NIDHI_SANDBOX_COA: readonly NidhiCoaSpec[] = [
  { postingKey: 'branch_cash', code: '1101', name: 'Nidhi Branch Cash', classType: 'asset', subType: 'cash', isCash: true },
  { postingKey: 'agent_cash', code: '1102', name: 'Nidhi Agent Field Cash', classType: 'asset', subType: 'cash', isCash: true },
  { postingKey: 'bank_account', code: '1201', name: 'Nidhi Settlement Bank Account', classType: 'asset', subType: 'bank', isCash: true },
  { postingKey: 'loan_receivable', code: '1310', name: 'Nidhi Secured Loan Principal Receivable', classType: 'asset', subType: 'receivable' },
  { postingKey: 'loan_interest_receivable', code: '1320', name: 'Nidhi Secured Loan Interest Receivable', classType: 'asset', subType: 'receivable' },
  { postingKey: 'interbranch_clearing', code: '1390', name: 'Nidhi Interbranch Clearing', classType: 'asset', subType: 'clearing' },
  { postingKey: 'fd_liability', code: '2110', name: 'Member Fixed Deposit Liability', classType: 'liability', subType: 'deposit' },
  { postingKey: 'rd_liability', code: '2120', name: 'Member Recurring Deposit Liability', classType: 'liability', subType: 'deposit' },
  { postingKey: 'interest_payable', code: '2130', name: 'Deposit Interest Payable', classType: 'liability', subType: 'payable' },
  { postingKey: 'matured_payable', code: '2140', name: 'Matured Deposit Payable', classType: 'liability', subType: 'payable' },
  { postingKey: 'unclaimed_payable', code: '2150', name: 'Unclaimed Matured Deposit Payable', classType: 'liability', subType: 'payable' },
  { postingKey: 'dividend_payable', code: '2160', name: 'Member Dividend Payable', classType: 'liability', subType: 'payable' },
  { postingKey: 'share_subscription_pending', code: '2170', name: 'Share Subscription Pending Allotment', classType: 'liability', subType: 'capital_pending' },
  { postingKey: 'tds_payable', code: '2210', name: 'TDS Withholding Payable', classType: 'liability', subType: 'tax' },
  { postingKey: 'share_capital', code: '3110', name: 'Member Paid-Up Share Capital', classType: 'equity', subType: 'capital' },
  { postingKey: 'retained_earnings', code: '3200', name: 'Nidhi Retained Earnings', classType: 'equity', subType: 'reserves' },
  { postingKey: 'deposit_interest_expense', code: '5110', name: 'Member Deposit Interest Expense', classType: 'expense', subType: 'interest_expense' },
] as const;

export function buildSandboxLedgerMatrixSummary(): { matrix: NidhiPostingMatrix; sha256: string } {
  const accounts = Object.fromEntries(NIDHI_SANDBOX_COA.map((a) => [a.postingKey, a.code])) as NidhiPostingMatrix['accounts'];
  const matrix: NidhiPostingMatrix = {
    version: 'nidhi-sandbox-v1',
    accounts,
  };
  return { matrix, sha256: nidhiPostingMatrixHash(matrix) };
}

export async function ensureNidhiSandboxCoaAndPeriodInTx(
  tx: Prisma.TransactionClient,
  tenantId: string,
  appType: string,
  asOf = new Date(),
) {
  for (const item of NIDHI_SANDBOX_COA) {
    await tx.account.upsert({
      where: { tenantId_code: { tenantId, code: item.code } },
      update: { isActive: true, deletedAt: null },
      create: {
        tenantId,
        code: item.code,
        name: item.name,
        classType: item.classType,
        subType: item.subType,
        normalSide: defaultNormalSide(item.classType),
        isCash: item.isCash ?? false,
        isSystem: true,
        isActive: true,
      },
    });
  }

  const periodKey = asOf.toISOString().slice(0, 7);
  const year = asOf.getUTCFullYear();
  const month = asOf.getUTCMonth();
  const periodFrom = new Date(Date.UTC(year, month, 1));
  const periodTo = new Date(Date.UTC(year, month + 1, 0));
  const fyStart = month >= 3 ? year : year - 1;
  const fiscalYear = `FY${fyStart}-${String((fyStart + 1) % 100).padStart(2, '0')}`;

  await tx.accountingPeriod.upsert({
    where: { tenantId_appType_periodKey: { tenantId, appType, periodKey } },
    update: {},
    create: {
      tenantId,
      appType,
      periodKey,
      periodFrom,
      periodTo,
      fiscalYear,
      status: 'open',
    },
  });

  return { coaCount: NIDHI_SANDBOX_COA.length, periodKey };
}

export type ReadinessCheckRow = {
  code: string;
  label: string;
  status: 'PASS' | 'PENDING' | 'BLOCKED_PENDING_SIGNOFF';
  detail: string;
};

export async function getNidhiActivationReadiness() {
  const edition = getNidhiEdition();
  if (!edition) throw new Error('NIDHI_EDITION_REQUIRED');
  const { tenantId } = edition;
  const now = new Date();
  const currentPeriodKey = now.toISOString().slice(0, 7);

  const [
    tenant,
    subscription,
    branches,
    staff,
    approvedPolicy,
    approvedTerms,
    coaCount,
    openPeriod,
  ] = await Promise.all([
    prisma.tenant.findFirst({ where: { id: tenantId, status: 'active', deletedAt: null }, select: { id: true, name: true } }),
    prisma.tenantSubscription.findUnique({ where: { tenantId }, select: { enabledModules: true, premiumAccountingEnabled: true, status: true } }),
    prisma.branch.findMany({ where: { tenantId, status: 'active', deletedAt: null }, select: { id: true, name: true, code: true, enabledModules: true, superadminId: true } }),
    prisma.user.findMany({
      where: { tenantId, appType: NIDHI_APP_TYPE, role: { in: ['superadmin', 'admin', 'agent'] }, status: 'active', deletedAt: null },
      select: { id: true, role: true },
    }),
    prisma.nidhiPolicyVersion.findFirst({
      where: { tenantId, appType: NIDHI_APP_TYPE, appliesFrom: { lte: now }, appliesUntil: { gt: now }, approval: { isNot: null } },
      select: { id: true, versionCode: true },
      orderBy: { appliesFrom: 'desc' },
    }),
    prisma.nidhiLendingPolicyTerms.findMany({
      where: { tenantId, appType: NIDHI_APP_TYPE, approvedAt: { not: null } },
      select: { collateralClass: true },
    }),
    prisma.account.count({ where: { tenantId, isActive: true, deletedAt: null, code: { in: NIDHI_SANDBOX_COA.map((c) => c.code) } } }),
    prisma.accountingPeriod.findUnique({
      where: { tenantId_appType_periodKey: { tenantId, appType: NIDHI_APP_TYPE, periodKey: currentPeriodKey } },
      select: { periodKey: true, status: true },
    }),
  ]);

  const activeBranches = branches.filter((b) => normalizeModuleList(b.enabledModules).includes(NIDHI_APP_TYPE));
  const makerAppointed = staff.some((u) => sandboxPolicyReviewerRole(u.id) === 'maker');
  const checkerAppointed = staff.some((u) => sandboxPolicyReviewerRole(u.id) === 'checker');
  const coveredClasses = new Set(approvedTerms.map((t) => t.collateralClass));
  const subModules = subscription ? normalizeModuleList(subscription.enabledModules) : [];

  const checks: ReadinessCheckRow[] = [
    {
      code: 'TENANT_SUBSCRIPTION',
      label: `${NIDHI_PRODUCT_NAME} tenant & subscription`,
      status: tenant && subscription?.status === 'active' && subscription.premiumAccountingEnabled && subModules.includes(NIDHI_APP_TYPE) ? 'PASS' : 'PENDING',
      detail: tenant ? `${tenant.name} (${tenant.id})` : 'Missing active tenant subscription',
    },
    {
      code: 'SANDBOX_BRANCHES',
      label: 'Scoped Nidhi branches',
      status: activeBranches.length > 0 ? 'PASS' : 'PENDING',
      detail: `${activeBranches.length} active branch(es)`,
    },
    {
      code: 'MAKER_CHECKER_AUTHORITY',
      label: 'Appointed Maker & Checker authority',
      status: makerAppointed && checkerAppointed ? 'PASS' : 'PENDING',
      detail: `maker=${makerAppointed ? 'yes' : 'no'}, checker=${checkerAppointed ? 'yes' : 'no'}`,
    },
    {
      code: 'APPROVED_POLICY_VERSION',
      label: 'Approved Nidhi policy version (N01-N13)',
      status: approvedPolicy ? 'PASS' : 'PENDING',
      detail: approvedPolicy ? approvedPolicy.versionCode : 'Awaiting active policy approval',
    },
    {
      code: 'APPROVED_LENDING_TERMS',
      label: 'Secured lending terms (GOLD, PROPERTY, FD_LIEN)',
      status: ['GOLD', 'PROPERTY', 'FD_LIEN'].every((cls) => coveredClasses.has(cls)) ? 'PASS' : 'PENDING',
      detail: `${coveredClasses.size}/3 collateral classes approved`,
    },
    {
      code: 'COA_AND_OPEN_PERIOD',
      label: 'Nidhi Chart of Accounts & open accounting period',
      status: coaCount === NIDHI_SANDBOX_COA.length && openPeriod?.status === 'open' ? 'PASS' : 'PENDING',
      detail: `${coaCount}/${NIDHI_SANDBOX_COA.length} COA accounts, period ${openPeriod?.periodKey ?? currentPeriodKey}: ${openPeriod?.status ?? 'missing'}`,
    },
  ];

  const governanceGates: ReadinessCheckRow[] = [
    {
      code: 'CA_CS_LEGAL_SIGNOFF',
      label: 'CA / CS / Legal Statutory Sign-off',
      status: 'BLOCKED_PENDING_SIGNOFF',
      detail: 'External NDH-1/2/3/4 and Nidhi Rules 2014 sign-off required prior to live launch.',
    },
    {
      code: 'CUSTOMER_BANK_TALLY_CONFIG',
      label: 'Customer Bank & Tally Production Mapping',
      status: 'BLOCKED_PENDING_SIGNOFF',
      detail: 'Customer bank parser formats and audited Tally ledger mappings pending confirmation.',
    },
    {
      code: 'LEGACY_DATA_MIGRATION',
      label: 'Opening Balances & Member Migration Verification',
      status: 'BLOCKED_PENDING_SIGNOFF',
      detail: 'Opening balance reconciliation sign-off pending.',
    },
    {
      code: 'PRODUCTION_LEDGER_ACTIVATION',
      label: 'Production Financial Execution Switch',
      status: 'BLOCKED_PENDING_SIGNOFF',
      detail: 'Remains strictly disabled in NIDHI_CORE sandbox edition.',
    },
  ];

  return {
    productionExecutionDisabled: true as const,
    edition: {
      id: edition.id,
      environment: edition.environment,
      tenantId: edition.tenantId,
      origin: edition.origin,
    },
    ledgerMatrixSha256: buildSandboxLedgerMatrixSummary().sha256,
    branches: activeBranches.map((b) => ({ id: b.id, name: b.name, code: b.code ?? '-' })),
    checks,
    governanceGates,
  };
}

export async function createSandboxBranch(
  actor: { tenantId: string; appType: string; role: string; userId: string },
  input: { name: string; code: string },
) {
  const edition = getNidhiEdition();
  if (!edition || process.env.NODE_ENV === 'production' || !isNidhiStaffScope(edition, actor) || actor.role !== 'superadmin') {
    throw new Error('NIDHI_ACTIVATION_FORBIDDEN');
  }
  const cleanName = input.name.trim();
  const cleanCode = input.code.trim().toUpperCase();
  if (!cleanName || !/^[A-Z0-9_-]{2,16}$/.test(cleanCode)) {
    throw new Error('NIDHI_INVALID_BRANCH_INPUT');
  }

  return prisma.$transaction(async (tx) => {
    const existing = await tx.branch.findUnique({
      where: { tenantId_code: { tenantId: edition.tenantId, code: cleanCode } },
      select: { id: true },
    });
    if (existing) throw new Error('NIDHI_BRANCH_CODE_EXISTS');

    const branch = await tx.branch.create({
      data: {
        tenantId: edition.tenantId,
        name: cleanName,
        code: cleanCode,
        status: 'active',
        enabledModules: JSON.stringify([NIDHI_APP_TYPE]),
        superadminId: actor.userId,
      },
      select: { id: true, name: true, code: true, status: true },
    });

    await tx.auditLog.create({
      data: {
        tenantId: edition.tenantId,
        userId: actor.userId,
        action: 'nidhi_sandbox_branch_created',
        entityType: 'branch',
        entityId: branch.id,
        newValue: JSON.stringify(branch),
      },
    });
    return branch;
  });
}

export async function runEnsureCoaAndPeriod(actor: { tenantId: string; appType: string; role: string; userId: string }) {
  const edition = getNidhiEdition();
  if (!edition || process.env.NODE_ENV === 'production' || !isNidhiStaffScope(edition, actor) || actor.role !== 'superadmin') {
    throw new Error('NIDHI_ACTIVATION_FORBIDDEN');
  }
  return prisma.$transaction(async (tx) => {
    const result = await ensureNidhiSandboxCoaAndPeriodInTx(tx, edition.tenantId, NIDHI_APP_TYPE);
    await tx.auditLog.create({
      data: {
        tenantId: edition.tenantId,
        userId: actor.userId,
        action: 'nidhi_sandbox_accounting_bootstrapped',
        entityType: 'tenant',
        entityId: edition.tenantId,
        newValue: JSON.stringify(result),
      },
    });
    return result;
  });
}
