import 'server-only';

import { Prisma } from '@prisma/client';
import prisma from '@/lib/db';
import { NIDHI_APP_TYPE } from '@/lib/nidhi/edition';

export type FinanceScopeActor = {
  tenantId: string;
  appType: string;
  branchId: string;
  userId: string;
  role: string;
};

export async function getNidhiCustomerFinanceData(actor: FinanceScopeActor) {
  const tenantScope = { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE };
  const branchScope = { ...tenantScope, branchId: actor.branchId };

  const [accounts, periods, journalSums, payoutBatches, bankExports, tallyManifests] = await Promise.all([
    prisma.account.findMany({
      where: { tenantId: actor.tenantId, isActive: true, deletedAt: null },
      orderBy: { code: 'asc' },
      select: { id: true, code: true, name: true, classType: true, subType: true },
    }),
    prisma.accountingPeriod.findMany({
      where: tenantScope,
      orderBy: { periodKey: 'desc' },
      take: 24,
      select: { id: true, periodKey: true, fiscalYear: true, status: true },
    }),
    prisma.journalLine.groupBy({
      by: ['accountId'],
      where: {
        entry: {
          ...branchScope,
          status: 'posted',
        },
      },
      _sum: { debit: true, credit: true },
    }),
    prisma.nidhiPayoutBatch.findMany({
      where: branchScope,
      orderBy: { createdAt: 'desc' },
      take: 25,
      select: {
        id: true,
        batchKey: true,
        payoutType: true,
        businessDate: true,
        status: true,
        itemCount: true,
        totalGross: true,
        totalTax: true,
        totalNet: true,
      },
    }),
    prisma.nidhiBankExportBatch.findMany({
      where: branchScope,
      orderBy: { exportedAt: 'desc' },
      take: 25,
      select: {
        id: true,
        fileFormat: true,
        fileHash: true,
        controlCount: true,
        controlSum: true,
        exportedAt: true,
      },
    }),
    prisma.nidhiTallyExportManifest.findMany({
      where: branchScope,
      orderBy: { createdAt: 'desc' },
      take: 25,
      select: {
        id: true,
        periodFrom: true,
        periodTo: true,
        voucherCount: true,
        totalDebit: true,
        totalCredit: true,
        fileHash: true,
        createdAt: true,
      },
    }),
  ]);

  const sumMap = new Map(
    journalSums.map((row) => [
      row.accountId,
      {
        debit: new Prisma.Decimal(row._sum.debit ?? 0),
        credit: new Prisma.Decimal(row._sum.credit ?? 0),
      },
    ]),
  );

  let totalDebit = new Prisma.Decimal(0);
  let totalCredit = new Prisma.Decimal(0);
  const trialBalance = accounts.map((acc) => {
    const totals = sumMap.get(acc.id) ?? { debit: new Prisma.Decimal(0), credit: new Prisma.Decimal(0) };
    totalDebit = totalDebit.plus(totals.debit);
    totalCredit = totalCredit.plus(totals.credit);
    return {
      id: acc.id,
      code: acc.code,
      name: acc.name,
      classType: acc.classType,
      debit: totals.debit.toFixed(2),
      credit: totals.credit.toFixed(2),
    };
  });

  return {
    summary: {
      coaCount: accounts.length,
      openPeriods: periods.filter((p) => p.status === 'open').length,
      totalDebit: totalDebit.toFixed(2),
      totalCredit: totalCredit.toFixed(2),
      isBalanced: totalDebit.eq(totalCredit),
      payoutBatches: payoutBatches.length,
      tallyManifests: tallyManifests.length,
    },
    trialBalance,
    periods: periods.map((p) => ({
      id: p.id,
      periodKey: p.periodKey,
      fiscalYear: p.fiscalYear,
      status: p.status,
    })),
    payoutBatches: payoutBatches.map((b) => ({
      id: b.id,
      batchKey: b.batchKey,
      payoutType: b.payoutType,
      businessDate: b.businessDate.toISOString().slice(0, 10),
      status: b.status,
      itemCount: b.itemCount,
      totalGross: b.totalGross.toFixed(2),
      totalTax: b.totalTax.toFixed(2),
      totalNet: b.totalNet.toFixed(2),
    })),
    bankExports: bankExports.map((e) => ({
      id: e.id,
      fileFormat: e.fileFormat,
      fileHash: e.fileHash,
      controlCount: e.controlCount,
      controlSum: e.controlSum.toFixed(2),
      exportedAt: e.exportedAt.toISOString().slice(0, 10),
    })),
    tallyManifests: tallyManifests.map((m) => ({
      id: m.id,
      periodFrom: m.periodFrom.toISOString().slice(0, 10),
      periodTo: m.periodTo.toISOString().slice(0, 10),
      voucherCount: m.voucherCount,
      totalDebit: m.totalDebit.toFixed(2),
      totalCredit: m.totalCredit.toFixed(2),
      fileHash: m.fileHash,
    })),
  };
}
