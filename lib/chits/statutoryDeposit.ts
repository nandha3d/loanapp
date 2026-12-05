import prisma from '@/lib/db';
import { scopedBranchWhere } from '@/lib/api/v1-auth';
import { createChitAudit } from './audit';
import { roundMoney } from './calculations';

export const STATUTORY_DEPOSIT_TYPES = [
  'APPROVED_BANK_FDR',
  'GOVERNMENT_TREASURY',
  'POST_OFFICE_PLEDGED',
  'BANK_GUARANTEE',
] as const;

export type StatutoryDepositType = (typeof STATUTORY_DEPOSIT_TYPES)[number];

export const STATUTORY_RELEASE_RULES = [
  'TWO_MONTHS',
  'REGISTRAR_ORDER',
  'CHIT_COMPLETION',
  'CUSTOM_DATE',
] as const;

export type StatutoryReleaseRule = (typeof STATUTORY_RELEASE_RULES)[number];

export const STATUTORY_DEPOSIT_STATUS = {
  DEPOSITED_PLEDGED: 'deposited_pledged',
  ELIGIBLE_FOR_RELEASE: 'eligible_for_release',
  RELEASED_WITHDRAWN: 'released_withdrawn',
} as const;

export const DEFAULT_STATUTORY_DEPOSIT_NAME =
  'Foreman Statutory Security Deposit (Registrar FDR)';

export type StatutoryDepositScope = {
  tenantId: string;
  appType: string;
  branchId?: string | null;
  userId?: string | null;
  role?: string | null;
};

export function computeEligibleReleaseDate(params: {
  depositDate: Date;
  releaseRule: StatutoryReleaseRule;
  customReleaseDate?: Date | null;
  groupEndDate?: Date | null;
}): Date | null {
  if (params.releaseRule === 'TWO_MONTHS') {
    const d = new Date(params.depositDate);
    d.setMonth(d.getMonth() + 2);
    return d;
  }
  if (params.releaseRule === 'CHIT_COMPLETION') {
    return params.groupEndDate ?? null;
  }
  if (params.releaseRule === 'CUSTOM_DATE') {
    return params.customReleaseDate ?? null;
  }
  return params.customReleaseDate ?? null;
}

export function resolveStatutoryDepositDisplayStatus(row: {
  status: string;
  eligibleReleaseDate: Date | null;
}): string {
  if (row.status === STATUTORY_DEPOSIT_STATUS.RELEASED_WITHDRAWN) {
    return STATUTORY_DEPOSIT_STATUS.RELEASED_WITHDRAWN;
  }
  if (
    row.eligibleReleaseDate &&
    row.eligibleReleaseDate.getTime() <= Date.now()
  ) {
    return STATUTORY_DEPOSIT_STATUS.ELIGIBLE_FOR_RELEASE;
  }
  return STATUTORY_DEPOSIT_STATUS.DEPOSITED_PLEDGED;
}

function toBranchScopeClaims(scope: StatutoryDepositScope) {
  return {
    tenantId: scope.tenantId,
    appType: scope.appType,
    userId: scope.userId ?? '',
    role: scope.role ?? 'agent',
    branchId: scope.branchId ?? null,
  };
}

/**
 * Records a Period-1 / Section 20 Registrar Statutory Deposit.
 * Deliberately does NOT post to AccountEntry or branch cash float so
 * statutory pledged funds remain isolated from the company operating ledger.
 */
export async function recordChitStatutoryDeposit(
  tx: any,
  scope: StatutoryDepositScope,
  input: {
    chitGroupId: string;
    auctionId?: string | null;
    periodNumber?: number;
    depositName?: string;
    depositType?: StatutoryDepositType;
    bankName: string;
    bankBranch?: string | null;
    receiptOrFdrNo: string;
    registrarOffice?: string | null;
    depositAmount: number;
    depositDate: Date;
    releaseRule?: StatutoryReleaseRule;
    customReleaseDate?: Date | null;
    notes?: string | null;
  },
) {
  const group = await tx.chitGroup.findFirst({
    where: {
      id: input.chitGroupId,
      tenantId: scope.tenantId,
      appType: scope.appType,
      deletedAt: null,
      ...scopedBranchWhere(toBranchScopeClaims(scope)),
    },
    select: {
      id: true,
      branchId: true,
      name: true,
      chitValue: true,
      registrarOffice: true,
      approvedBankName: true,
      endDate: true,
    },
  });
  if (!group) throw new Error('Chit group not found');

  const periodNumber = Math.max(1, Math.trunc(input.periodNumber ?? 1));
  const depositAmount = roundMoney(input.depositAmount);
  if (!(depositAmount > 0)) {
    throw new Error('Deposit amount must be greater than zero');
  }
  const receiptOrFdrNo = input.receiptOrFdrNo.trim();
  if (!receiptOrFdrNo) {
    throw new Error('FDR / Deposit receipt number is required');
  }
  const bankName = (input.bankName || group.approvedBankName || '').trim();
  if (!bankName) {
    throw new Error('Approved bank / treasury name is required');
  }

  const releaseRule: StatutoryReleaseRule =
    input.releaseRule && STATUTORY_RELEASE_RULES.includes(input.releaseRule)
      ? input.releaseRule
      : 'TWO_MONTHS';
  const depositType: StatutoryDepositType =
    input.depositType && STATUTORY_DEPOSIT_TYPES.includes(input.depositType)
      ? input.depositType
      : 'APPROVED_BANK_FDR';

  const eligibleReleaseDate = computeEligibleReleaseDate({
    depositDate: input.depositDate,
    releaseRule,
    customReleaseDate: input.customReleaseDate ?? null,
    groupEndDate: group.endDate ?? null,
  });

  const existing = await tx.chitStatutoryDeposit.findFirst({
    where: {
      chitGroupId: group.id,
      periodNumber,
      receiptOrFdrNo,
    },
  });
  if (existing) return existing;

  const created = await tx.chitStatutoryDeposit.create({
    data: {
      tenantId: scope.tenantId,
      appType: scope.appType,
      branchId: group.branchId ?? scope.branchId ?? null,
      chitGroupId: group.id,
      auctionId: input.auctionId ?? null,
      periodNumber,
      depositName: (input.depositName || DEFAULT_STATUTORY_DEPOSIT_NAME).trim(),
      depositType,
      bankName,
      bankBranch: input.bankBranch?.trim() || null,
      receiptOrFdrNo,
      registrarOffice: (input.registrarOffice || group.registrarOffice || '').trim() || null,
      depositAmount,
      depositDate: input.depositDate,
      releaseRule,
      eligibleReleaseDate,
      status: STATUTORY_DEPOSIT_STATUS.DEPOSITED_PLEDGED,
      creditedToCompanyLedger: false,
      notes: input.notes?.trim() || null,
      createdBy: scope.userId ?? null,
    },
  });

  await createChitAudit(tx, {
    tenantId: scope.tenantId,
    userId: scope.userId ?? null,
    entityType: 'chit_statutory_deposit',
    entityId: created.id,
    action: 'record_statutory_deposit',
    newValue: {
      chitGroupId: group.id,
      periodNumber,
      depositType,
      receiptOrFdrNo,
      depositAmount,
      releaseRule,
      eligibleReleaseDate: eligibleReleaseDate?.toISOString() ?? null,
      offCompanyLedger: true,
    },
  });

  return created;
}

/**
 * Releases / withdraws a Registrar Statutory Deposit once eligible under chit rules
 * (default 2 months) or with an explicit Registrar Release Order number.
 */
export async function releaseChitStatutoryDeposit(
  tx: any,
  scope: StatutoryDepositScope,
  input: {
    depositId: string;
    releaseOrderNo: string;
    releasedAt?: Date;
    releasedAmount?: number;
    creditToCompanyLedger?: boolean;
    forceEarlyRelease?: boolean;
    notes?: string | null;
  },
) {
  const existing = await tx.chitStatutoryDeposit.findFirst({
    where: {
      id: input.depositId,
      tenantId: scope.tenantId,
      appType: scope.appType,
      ...scopedBranchWhere(toBranchScopeClaims(scope)),
    },
  });
  if (!existing) throw new Error('Statutory deposit record not found');
  if (existing.status === STATUTORY_DEPOSIT_STATUS.RELEASED_WITHDRAWN) {
    throw new Error('Statutory deposit is already released');
  }

  const releaseOrderNo = input.releaseOrderNo.trim();
  if (!releaseOrderNo) {
    throw new Error('Registrar Release Order / Sanction number is required');
  }

  const releasedAt = input.releasedAt ?? new Date();
  if (
    existing.eligibleReleaseDate &&
    releasedAt.getTime() < existing.eligibleReleaseDate.getTime() &&
    !input.forceEarlyRelease
  ) {
    const dateStr = existing.eligibleReleaseDate.toISOString().slice(0, 10);
    throw new Error(
      `Deposit is under statutory lock-in until ${dateStr}. Enable Registrar early-release override with sanction order to release earlier.`,
    );
  }

  const releasedAmount = roundMoney(
    input.releasedAmount != null ? input.releasedAmount : Number(existing.depositAmount),
  );
  if (!(releasedAmount > 0)) {
    throw new Error('Released amount must be greater than zero');
  }

  const creditToCompanyLedger = Boolean(input.creditToCompanyLedger);

  const updated = await tx.chitStatutoryDeposit.update({
    where: { id: existing.id },
    data: {
      status: STATUTORY_DEPOSIT_STATUS.RELEASED_WITHDRAWN,
      releasedAt,
      releaseOrderNo,
      releasedAmount,
      creditedToCompanyLedger: creditToCompanyLedger,
      notes: input.notes?.trim() ? `${existing.notes ? existing.notes + '\n' : ''}${input.notes.trim()}` : existing.notes,
    },
  });

  if (creditToCompanyLedger) {
    await tx.accountEntry.create({
      data: {
        tenantId: scope.tenantId,
        appType: scope.appType,
        branchId: existing.branchId ?? scope.branchId ?? null,
        entryType: 'credit',
        category: 'chit_statutory_deposit_release',
        amount: releasedAmount,
        description: `Registrar statutory deposit released (${existing.receiptOrFdrNo}, Order: ${releaseOrderNo})`,
        referenceNo: releaseOrderNo,
        sourceId: existing.id,
        sourceType: 'chit_statutory_deposit',
        entryDate: releasedAt,
        createdBy: scope.userId ?? null,
      },
    });
  }

  await createChitAudit(tx, {
    tenantId: scope.tenantId,
    userId: scope.userId ?? null,
    entityType: 'chit_statutory_deposit',
    entityId: existing.id,
    action: 'release_statutory_deposit',
    newValue: {
      releaseOrderNo,
      releasedAmount,
      releasedAt: releasedAt.toISOString(),
      creditToCompanyLedger,
    },
  });

  return updated;
}

export async function listChitStatutoryDeposits(
  scope: StatutoryDepositScope,
  chitGroupId?: string,
) {
  const rows = await prisma.chitStatutoryDeposit.findMany({
    where: {
      tenantId: scope.tenantId,
      appType: scope.appType,
      ...scopedBranchWhere(toBranchScopeClaims(scope)),
      ...(chitGroupId ? { chitGroupId } : {}),
    },
    include: {
      chitGroup: { select: { id: true, name: true, groupCode: true } },
    },
    orderBy: [{ depositDate: 'desc' }, { createdAt: 'desc' }],
  });

  return rows.map((row) => ({
    ...row,
    depositAmount: Number(row.depositAmount),
    releasedAmount: row.releasedAmount != null ? Number(row.releasedAmount) : null,
    effectiveStatus: resolveStatutoryDepositDisplayStatus(row),
  }));
}
