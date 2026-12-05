import type { Prisma } from '@prisma/client';
import type { NidhiPolicyActor } from '../policyStore';

type Tx = Prisma.TransactionClient;
type Scope = Pick<NidhiPolicyActor, 'tenantId' | 'appType' | 'branchId'>;

export type NidhiDepositReservationType = 'SETTLEMENT' | 'RENEWAL' | 'PLEDGE_LIEN';

/**
 * Canonical lock order shared by Developer 1 (settlement/renewal/exit) and Developer 2 (secured lending):
 * 1. Tenant row (lockSandboxLedger)
 * 2. Member profile row (FOR UPDATE)
 * 3. Deposit account rows ordered by id ASC (FOR UPDATE)
 * 4. Active reservation / legacy lien check
 * 5. Period & ledger day (openSandboxLedgerPeriod)
 */
export async function lockNidhiMemberAndDeposits(
  tx: Tx,
  scope: Scope,
  memberProfileId: string,
  accountIds: readonly string[],
) {
  const memberRows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM nidhi_member_profiles
    WHERE tenant_id = ${scope.tenantId} AND app_type = ${scope.appType} AND branch_id = ${scope.branchId} AND id = ${memberProfileId}
    FOR UPDATE
  `;
  if (memberRows.length !== 1) throw new Error('NIDHI_MEMBER_NOT_FOUND');

  const uniqueSorted = [...new Set(accountIds)].sort((a, b) => a.localeCompare(b));
  if (uniqueSorted.length > 0) {
    for (const accountId of uniqueSorted) {
      const rows = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM nidhi_deposit_accounts
        WHERE tenant_id = ${scope.tenantId} AND app_type = ${scope.appType} AND branch_id = ${scope.branchId} AND id = ${accountId}
        FOR UPDATE
      `;
      if (rows.length !== 1) throw new Error('NIDHI_DEPOSIT_ACCOUNT_NOT_FOUND');
    }
  }
}

export async function getActiveDepositReservation(tx: Tx, scope: Scope, accountId: string) {
  return tx.nidhiDepositReservation.findFirst({
    where: { ...scope, activeAccountId: accountId, status: { in: ['RESERVED', 'ACTIVE'] } },
  });
}

export async function assertNidhiDepositUnencumberedInTx(
  tx: Tx,
  scope: Scope,
  accountId: string,
  allowOwnReference?: { reservationType: NidhiDepositReservationType; referenceId: string },
) {
  const existing = await getActiveDepositReservation(tx, scope, accountId);
  if (existing) {
    if (
      allowOwnReference &&
      existing.reservationType === allowOwnReference.reservationType &&
      existing.referenceId === allowOwnReference.referenceId
    ) {
      return existing;
    }
    throw new Error('NIDHI_DEPOSIT_ENCUMBERED');
  }
  return null;
}

export async function reserveNidhiDepositInTx(
  tx: Tx,
  actor: NidhiPolicyActor,
  input: {
    accountId: string;
    reservationType: NidhiDepositReservationType;
    referenceId: string;
    amount: string;
    expiresAt?: Date | null;
    status?: 'RESERVED' | 'ACTIVE';
  },
) {
  const scope = { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId };
  const existingByRef = await tx.nidhiDepositReservation.findUnique({
    where: {
      tenantId_appType_branchId_reservationType_referenceId: {
        ...scope,
        reservationType: input.reservationType,
        referenceId: input.referenceId,
      },
    },
  });
  if (existingByRef) {
    if (existingByRef.accountId !== input.accountId) throw new Error('NIDHI_DEPOSIT_RESERVATION_CONFLICT');
    return existingByRef;
  }

  await assertNidhiDepositUnencumberedInTx(tx, scope, input.accountId);

  try {
    return await tx.nidhiDepositReservation.create({
      data: {
        ...scope,
        accountId: input.accountId,
        activeAccountId: input.accountId,
        reservationType: input.reservationType,
        status: input.status ?? 'RESERVED',
        referenceId: input.referenceId,
        amount: input.amount,
        expiresAt: input.expiresAt ?? null,
        makerId: actor.userId,
        checkerId: input.status === 'ACTIVE' ? actor.userId : null,
      },
    });
  } catch (err) {
    if ((err as { code?: string })?.code === 'P2002') {
      throw new Error('NIDHI_DEPOSIT_ENCUMBERED');
    }
    throw err;
  }
}

export async function activateNidhiDepositLienInTx(
  tx: Tx,
  actor: NidhiPolicyActor,
  accountId: string,
  loanId: string,
) {
  const scope = { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId };
  const reservation = await tx.nidhiDepositReservation.findUnique({
    where: {
      tenantId_appType_branchId_reservationType_referenceId: {
        ...scope,
        reservationType: 'PLEDGE_LIEN',
        referenceId: loanId,
      },
    },
  });
  if (!reservation || reservation.accountId !== accountId || !['RESERVED', 'ACTIVE'].includes(reservation.status)) {
    throw new Error('NIDHI_DEPOSIT_LIEN_NOT_RESERVED');
  }
  if (reservation.status === 'ACTIVE') return reservation;
  return tx.nidhiDepositReservation.update({
    where: { id: reservation.id },
    data: { status: 'ACTIVE', checkerId: actor.userId },
  });
}

export async function releaseNidhiDepositReservationInTx(
  tx: Tx,
  actor: NidhiPolicyActor,
  input: {
    accountId: string;
    reservationType: NidhiDepositReservationType;
    referenceId: string;
    terminalStatus: 'CONSUMED' | 'RELEASED' | 'CANCELLED';
    releaseRef: string;
  },
) {
  const scope = { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId };
  const reservation = await tx.nidhiDepositReservation.findUnique({
    where: {
      tenantId_appType_branchId_reservationType_referenceId: {
        ...scope,
        reservationType: input.reservationType,
        referenceId: input.referenceId,
      },
    },
  });
  if (!reservation || reservation.accountId !== input.accountId) {
    throw new Error('NIDHI_DEPOSIT_RESERVATION_NOT_FOUND');
  }
  if (reservation.status === input.terminalStatus && reservation.activeAccountId === null) {
    return reservation;
  }
  if (!['RESERVED', 'ACTIVE'].includes(reservation.status)) {
    throw new Error('NIDHI_DEPOSIT_RESERVATION_STATE');
  }
  return tx.nidhiDepositReservation.update({
    where: { id: reservation.id },
    data: {
      status: input.terminalStatus,
      activeAccountId: null,
      checkerId: reservation.checkerId ?? actor.userId,
      releaseRef: input.releaseRef,
      releasedAt: new Date(),
    },
  });
}
