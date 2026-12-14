import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { lockSandboxLedger, runNidhiLedgerTransaction } from '@/lib/accounting/nidhiLedger';
import prisma from '@/lib/db';
import { nidhiEvidenceHash, nidhiMoney, nidhiReference } from '../approvalIntent';
import { requireNidhiBranchAuthority } from '../branchAuthority';
import { requireNidhiDepositShareEligibility } from '../membership/members';
import { onboardingEnabled, requireCurrentOnboardingKyc } from '../membership/onboardingPolicy';
import type { NidhiPolicyActor } from '../policyStore';

type Actor = NidhiPolicyActor;
const SAV_GROUP = 'nidhi_savings_accounts';
const SAV_INT_GROUP = 'nidhi_savings_interest_batches';
const SavDecimal = Prisma.Decimal.clone({ precision: 34 });
const noCash = new Prisma.Decimal(0);

export interface NidhiSavingsAccountRecord {
  accountId: string;
  accountNumber: string;
  memberProfileId: string;
  productCode: string;
  availableBalance: string;
  unclearedBalance: string;
  holdAmount: string;
  status: 'ACTIVE' | 'FROZEN' | 'CLOSED';
  freezeReason?: string;
  freezeScope?: 'DEBIT_ONLY' | 'FULL';
  freezeEffectiveDate?: string;
  openedById: string;
  openedAt: string;
  closedAt?: string;
  transactions: Array<{
    txId: string;
    type: 'DEPOSIT' | 'WITHDRAWAL' | 'INTEREST_CREDIT';
    amount: string;
    cleared: boolean;
    mode: string;
    at: string;
  }>;
}

export const nidhiSavingsAccountNumber = z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{3,40}$/);

const openSavSchema = z.object({
  memberProfileId: nidhiReference,
  accountNumber: nidhiSavingsAccountNumber,
  productCode: z.string().trim().min(2).max(40).default('SAV-STD'),
  initialDeposit: nidhiMoney.default('0.00'),
  chequeFacilityRequested: z.boolean().default(false),
}).strict();

async function requireSavingsBranch(tx: Prisma.TransactionClient, actor: Actor, memberProfileId: string) {
  const member = await tx.nidhiMemberProfile.findFirst({
    where: { id: memberProfileId, tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId },
    select: { id: true },
  });
  if (!member) throw new Error('NIDHI_SAVINGS_ACCOUNT_NOT_FOUND');
}

function checkSavingsLimit(
  tx: Prisma.TransactionClient, actor: Actor, action: string, accountNumber: string, amount: Prisma.Decimal,
  cash: boolean, snapshot: unknown,
) {
  return requireNidhiBranchAuthority(tx, actor, {
    action, amount, cash: cash ? amount : noCash, subject: accountNumber,
    requesterId: actor.userId, intent: JSON.stringify(snapshot),
  });
}

export async function openSavingsAccount(
  actor: Actor,
  input: z.input<typeof openSavSchema>,
): Promise<NidhiSavingsAccountRecord> {
  const parsed = openSavSchema.parse(input);
  if (parsed.chequeFacilityRequested) {
    throw new Error('NIDHI_SAVINGS_CHEQUE_FACILITY_PROHIBITED');
  }

  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    const member = await tx.nidhiMemberProfile.findFirst({
      where: {
        id: parsed.memberProfileId,
        tenantId: actor.tenantId,
        appType: actor.appType,
        branchId: actor.branchId,
        membershipStatus: 'approved',
      },
      select: { id: true, customerId: true },
    });
    if (!member) throw new Error('NIDHI_MEMBER_NOT_APPROVED');
    await requireCurrentOnboardingKyc(tx, actor, member.customerId);

    const [hasShareTerms, hasOnboarding] = await Promise.all([
      tx.nidhiShareTerms.findFirst({
        where: { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId, approvedAt: { not: null }, checkerId: { not: null } },
        select: { id: true },
      }),
      onboardingEnabled(tx, actor.tenantId),
    ]);
    if (hasShareTerms || hasOnboarding) {
      await requireNidhiDepositShareEligibility(tx, actor, parsed.memberProfileId, 'SAVINGS');
    }

    const key = `nidhi_sav:${parsed.accountNumber}`;
    const existing = await tx.appSetting.findUnique({
      where: { tenantId_key: { tenantId: actor.tenantId, key } },
    });
    if (existing) throw new Error('NIDHI_SAVINGS_ACCOUNT_DUPLICATE');

    const now = new Date().toISOString();
    const initAmt = new SavDecimal(parsed.initialDeposit);
    if (initAmt.gt(0)) await checkSavingsLimit(tx, actor, 'savings_opening_deposit', parsed.accountNumber, initAmt, true, parsed);
    const record: NidhiSavingsAccountRecord = {
      accountId: parsed.accountNumber,
      accountNumber: parsed.accountNumber,
      memberProfileId: parsed.memberProfileId,
      productCode: parsed.productCode,
      availableBalance: initAmt.toFixed(2),
      unclearedBalance: '0.00',
      holdAmount: '0.00',
      status: 'ACTIVE',
      openedById: actor.userId,
      openedAt: now,
      transactions: initAmt.gt(0)
        ? [{ txId: `sav_open_${parsed.accountNumber}`, type: 'DEPOSIT', amount: initAmt.toFixed(2), cleared: true, mode: 'CASH', at: now }]
        : [],
    };
    await tx.appSetting.create({
      data: { tenantId: actor.tenantId, key, value: JSON.stringify(record), group: SAV_GROUP },
    });
    return record;
  });
}

export async function postSavingsDeposit(
  actor: Actor,
  input: { accountNumber: string; amount: string; mode: 'CASH' | 'BANK_TRANSFER' | 'CHEQUE'; cleared: boolean },
): Promise<NidhiSavingsAccountRecord> {
  const amt = new SavDecimal(nidhiMoney.parse(input.amount));
  if (amt.lte(0)) throw new Error('NIDHI_SAVINGS_AMOUNT_POSITIVE_REQUIRED');

  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    const key = `nidhi_sav:${input.accountNumber}`;
    const row = await tx.appSetting.findUnique({
      where: { tenantId_key: { tenantId: actor.tenantId, key } },
    });
    if (!row) throw new Error('NIDHI_SAVINGS_ACCOUNT_NOT_FOUND');
    const rec = JSON.parse(row.value) as NidhiSavingsAccountRecord;
    await requireSavingsBranch(tx, actor, rec.memberProfileId);
    if (rec.status === 'CLOSED') throw new Error('NIDHI_SAVINGS_ACCOUNT_CLOSED');

    const avail = new SavDecimal(rec.availableBalance);
    const uncleared = new SavDecimal(rec.unclearedBalance);
    await checkSavingsLimit(tx, actor, 'savings_deposit', rec.accountNumber, amt, input.mode === 'CASH', [row.updatedAt, input]);
    const updated: NidhiSavingsAccountRecord = {
      ...rec,
      availableBalance: input.cleared ? avail.plus(amt).toFixed(2) : avail.toFixed(2),
      unclearedBalance: input.cleared ? uncleared.toFixed(2) : uncleared.plus(amt).toFixed(2),
      transactions: [
        ...rec.transactions,
        {
          txId: `sav_dep_${rec.transactions.length + 1}`,
          type: 'DEPOSIT',
          amount: amt.toFixed(2),
          cleared: input.cleared,
          mode: input.mode,
          at: new Date().toISOString(),
        },
      ],
    };
    await tx.appSetting.update({ where: { id: row.id }, data: { value: JSON.stringify(updated) } });
    return updated;
  });
}

export async function withdrawSavings(
  actor: Actor,
  input: { accountNumber: string; amount: string; cashLimit?: string; mode: 'CASH' | 'BANK_TRANSFER' },
): Promise<NidhiSavingsAccountRecord> {
  const amt = new SavDecimal(nidhiMoney.parse(input.amount));
  if (amt.lte(0)) throw new Error('NIDHI_SAVINGS_AMOUNT_POSITIVE_REQUIRED');
  const limit = new SavDecimal(input.cashLimit ?? '20000.00');
  if (input.mode === 'CASH' && amt.gt(limit)) {
    throw new Error('NIDHI_SAVINGS_CASH_LIMIT_EXCEEDED');
  }

  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const key = `nidhi_sav:${input.accountNumber}`;
    const row = await tx.appSetting.findUnique({
      where: { tenantId_key: { tenantId: actor.tenantId, key } },
    });
    if (!row) throw new Error('NIDHI_SAVINGS_ACCOUNT_NOT_FOUND');
    const rec = JSON.parse(row.value) as NidhiSavingsAccountRecord;
    await requireSavingsBranch(tx, actor, rec.memberProfileId);
    if (rec.status === 'FROZEN') throw new Error('NIDHI_SAVINGS_ACCOUNT_FROZEN');
    if (rec.status === 'CLOSED') throw new Error('NIDHI_SAVINGS_ACCOUNT_CLOSED');

    const withdrawable = new SavDecimal(rec.availableBalance).minus(rec.holdAmount);
    if (amt.gt(withdrawable)) {
      throw new Error('NIDHI_SAVINGS_INSUFFICIENT_AVAILABLE_BALANCE');
    }
    await checkSavingsLimit(tx, actor, 'savings_withdrawal', rec.accountNumber, amt, input.mode === 'CASH', [row.updatedAt, input]);

    const updated: NidhiSavingsAccountRecord = {
      ...rec,
      availableBalance: new SavDecimal(rec.availableBalance).minus(amt).toFixed(2),
      transactions: [
        ...rec.transactions,
        {
          txId: `sav_wd_${rec.transactions.length + 1}`,
          type: 'WITHDRAWAL',
          amount: amt.toFixed(2),
          cleared: true,
          mode: input.mode,
          at: new Date().toISOString(),
        },
      ],
    };
    await tx.appSetting.update({ where: { id: row.id }, data: { value: JSON.stringify(updated) } });
    return updated;
  });
}

export async function creditSavingsInterest(
  actor: Actor,
  input: {
    accountNumber: string;
    businessDate: string;
    qualifyingCap: string;
    annualRatePct: string;
    days: number;
  },
) {
  const cap = new SavDecimal(nidhiMoney.parse(input.qualifyingCap));
  const rate = new SavDecimal(nidhiMoney.parse(input.annualRatePct));

  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const key = `nidhi_sav:${input.accountNumber}`;
    const row = await tx.appSetting.findUnique({
      where: { tenantId_key: { tenantId: actor.tenantId, key } },
    });
    if (!row) throw new Error('NIDHI_SAVINGS_ACCOUNT_NOT_FOUND');
    const rec = JSON.parse(row.value) as NidhiSavingsAccountRecord;
    await requireSavingsBranch(tx, actor, rec.memberProfileId);
    const batchKey = `nidhi_sav_int:${input.accountNumber}:${input.businessDate}`;
    const existingBatch = await tx.appSetting.findUnique({
      where: { tenantId_key: { tenantId: actor.tenantId, key: batchKey } },
    });
    if (existingBatch) {
      return { ...(JSON.parse(existingBatch.value) as Record<string, unknown>), replayed: true };
    }

    const qualifyingBalance = SavDecimal.min(new SavDecimal(rec.availableBalance), cap);
    const interest = qualifyingBalance
      .times(rate)
      .div(100)
      .times(input.days)
      .div(365)
      .toDecimalPlaces(2, SavDecimal.ROUND_HALF_UP);
    if (interest.gt(0)) await checkSavingsLimit(tx, actor, 'savings_interest', rec.accountNumber, interest, false, [row.updatedAt, input]);

    const updated: NidhiSavingsAccountRecord = {
      ...rec,
      availableBalance: new SavDecimal(rec.availableBalance).plus(interest).toFixed(2),
      transactions: [
        ...rec.transactions,
        {
          txId: `sav_int_${input.businessDate}`,
          type: 'INTEREST_CREDIT',
          amount: interest.toFixed(2),
          cleared: true,
          mode: 'ACCRUAL_BATCH',
          at: new Date().toISOString(),
        },
      ],
    };
    await tx.appSetting.update({ where: { id: row.id }, data: { value: JSON.stringify(updated) } });
    const summary = {
      accountNumber: input.accountNumber,
      businessDate: input.businessDate,
      qualifyingBalance: qualifyingBalance.toFixed(2),
      interestCredited: interest.toFixed(2),
    };
    await tx.appSetting.create({
      data: { tenantId: actor.tenantId, key: batchKey, value: JSON.stringify(summary), group: SAV_INT_GROUP },
    });
    return { ...summary, replayed: false };
  });
}

export async function freezeOrCloseSavingsAccount(
  actor: Actor,
  input: {
    accountNumber: string;
    action: 'FREEZE' | 'UNFREEZE' | 'CLOSE';
    reason: string;
    scope?: 'DEBIT_ONLY' | 'FULL';
    evidenceHash?: string;
  },
): Promise<NidhiSavingsAccountRecord> {
  if (input.evidenceHash) nidhiEvidenceHash.parse(input.evidenceHash);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const key = `nidhi_sav:${input.accountNumber}`;
    const row = await tx.appSetting.findUnique({
      where: { tenantId_key: { tenantId: actor.tenantId, key } },
    });
    if (!row) throw new Error('NIDHI_SAVINGS_ACCOUNT_NOT_FOUND');
    const rec = JSON.parse(row.value) as NidhiSavingsAccountRecord;
    await requireSavingsBranch(tx, actor, rec.memberProfileId);

    if (input.action === 'CLOSE') {
      const total = new SavDecimal(rec.availableBalance).plus(rec.unclearedBalance);
      if (total.gt(0)) throw new Error('NIDHI_SAVINGS_CLOSE_NONZERO_BALANCE');
      if (new SavDecimal(rec.holdAmount).gt(0) || rec.status === 'FROZEN') {
        throw new Error('NIDHI_SAVINGS_HOLD_ACTIVE');
      }
      const closed: NidhiSavingsAccountRecord = {
        ...rec,
        status: 'CLOSED',
        closedAt: new Date().toISOString(),
      };
      await tx.appSetting.update({ where: { id: row.id }, data: { value: JSON.stringify(closed) } });
      return closed;
    }

    const next: NidhiSavingsAccountRecord = {
      ...rec,
      status: input.action === 'FREEZE' ? 'FROZEN' : 'ACTIVE',
      freezeReason: input.action === 'FREEZE' ? input.reason : undefined,
      freezeScope: input.action === 'FREEZE' ? (input.scope ?? 'DEBIT_ONLY') : undefined,
      freezeEffectiveDate: input.action === 'FREEZE' ? new Date().toISOString().slice(0, 10) : undefined,
    };
    await tx.appSetting.update({ where: { id: row.id }, data: { value: JSON.stringify(next) } });
    return next;
  });
}

export async function getSavingsAccount(tx: Prisma.TransactionClient, tenantId: string, accountId: string) {
  const row = await tx.appSetting.findUnique({
    where: { tenantId_key: { tenantId, key: `nidhi_sav:${accountId}` }, group: SAV_GROUP },
    select: { value: true },
  });
  return row ? JSON.parse(row.value) as NidhiSavingsAccountRecord : null;
}

export async function listSavingsAccounts(tenantId: string): Promise<NidhiSavingsAccountRecord[]> {
  const rows = await prisma.appSetting.findMany({
    where: { tenantId, group: SAV_GROUP },
    orderBy: { updatedAt: 'desc' },
  });
  return rows.map((r) => JSON.parse(r.value) as NidhiSavingsAccountRecord);
}

export async function reconcileSavingsControlBalance(actor: Actor) {
  const accounts = await listSavingsAccounts(actor.tenantId);
  const memberIds = Array.from(new Set(accounts.map((a) => a.memberProfileId)));
  const branchMembers = memberIds.length
    ? await prisma.nidhiMemberProfile.findMany({
        where: { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId, id: { in: memberIds } },
        select: { id: true },
      })
    : [];
  const allowed = new Set(branchMembers.map((m) => m.id));
  const scopedAccounts = accounts.filter((a) => allowed.has(a.memberProfileId));
  let totalAvailable = new SavDecimal(0);
  let totalUncleared = new SavDecimal(0);
  for (const acct of scopedAccounts) {
    totalAvailable = totalAvailable.plus(acct.availableBalance);
    totalUncleared = totalUncleared.plus(acct.unclearedBalance);
  }
  return {
    branchId: actor.branchId,
    accountCount: scopedAccounts.length,
    totalAvailable: totalAvailable.toFixed(2),
    totalUncleared: totalUncleared.toFixed(2),
    totalCombined: totalAvailable.plus(totalUncleared).toFixed(2),
    reconciledAt: new Date().toISOString(),
  };
}
