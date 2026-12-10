import { Prisma } from '@prisma/client';
import { formatCsvRows, withNidhiDemoCsvWatermark } from '@/lib/nidhi/demoGuards';

const Decimal = Prisma.Decimal.clone({ precision: 34 });

export type StatementAccountInput = {
  id: string;
  code: string;
  name: string;
  classType: string;
  subType: string | null;
};

export type StatementJournalSumInput = {
  accountId: string;
  debit: string | Prisma.Decimal;
  credit: string | Prisma.Decimal;
};

export type StatementLine = {
  id: string;
  code: string;
  name: string;
  classType: string;
  subType: string | null;
  debit: string;
  credit: string;
  netBalance: string;
};

export type NidhiFinancialStatements = {
  mappingVersion: string;
  caSignoffStatus: 'pending CA/CS signature';
  consolidated: boolean;
  trialBalance: {
    rows: StatementLine[];
    totalDebit: string;
    totalCredit: string;
    isBalanced: boolean;
  };
  profitAndLoss: {
    income: StatementLine[];
    expense: StatementLine[];
    totalIncome: string;
    totalExpense: string;
    netSurplus: string;
  };
  balanceSheet: {
    assets: StatementLine[];
    liabilities: StatementLine[];
    equity: StatementLine[];
    currentYearSurplus: string;
    totalAssets: string;
    totalLiabilitiesAndEquity: string;
    isBalanced: boolean;
  };
  cashBankBook: {
    rows: StatementLine[];
    totalDebit: string;
    totalCredit: string;
    netBalance: string;
  };
  eliminations: {
    applied: boolean;
    eliminatedAccounts: StatementLine[];
    eliminationVariance: string;
    hasUnreconciledElimination: boolean;
  };
};

function isInterOfficeAccount(acc: StatementAccountInput): boolean {
  const code = acc.code.trim();
  const sub = (acc.subType ?? '').trim().toLowerCase();
  return (
    sub === 'clearing' ||
    sub === 'interbranch_clearing' ||
    code === '1390' ||
    code === '1190' ||
    code === '2190'
  );
}

function isCashOrBankAccount(acc: StatementAccountInput): boolean {
  const sub = (acc.subType ?? '').trim().toLowerCase();
  return sub === 'cash' || sub === 'bank';
}

export function buildNidhiFinancialStatements(
  accounts: readonly StatementAccountInput[],
  journalSums: readonly StatementJournalSumInput[],
  options?: { consolidated?: boolean; mappingVersion?: string },
): NidhiFinancialStatements {
  const consolidated = Boolean(options?.consolidated);
  const mappingVersion = options?.mappingVersion ?? 'nidhi-ca-map-v1-synthetic';
  const sumMap = new Map<string, { dr: InstanceType<typeof Decimal>; cr: InstanceType<typeof Decimal> }>();
  for (const row of journalSums) {
    const prev = sumMap.get(row.accountId) ?? { dr: new Decimal(0), cr: new Decimal(0) };
    sumMap.set(row.accountId, {
      dr: prev.dr.plus(row.debit),
      cr: prev.cr.plus(row.credit),
    });
  }

  let tbDr = new Decimal(0);
  let tbCr = new Decimal(0);
  const tbRows: StatementLine[] = [];
  const incomeRows: StatementLine[] = [];
  const expenseRows: StatementLine[] = [];
  const assetRows: StatementLine[] = [];
  const liabilityRows: StatementLine[] = [];
  const equityRows: StatementLine[] = [];
  const cashBookRows: StatementLine[] = [];
  const eliminatedAccounts: StatementLine[] = [];

  let totalIncome = new Decimal(0);
  let totalExpense = new Decimal(0);
  let totalAssets = new Decimal(0);
  let totalLiabilities = new Decimal(0);
  let totalEquity = new Decimal(0);
  let cashDr = new Decimal(0);
  let cashCr = new Decimal(0);
  let eliminationNet = new Decimal(0);

  for (const acc of accounts) {
    const sums = sumMap.get(acc.id) ?? { dr: new Decimal(0), cr: new Decimal(0) };
    tbDr = tbDr.plus(sums.dr);
    tbCr = tbCr.plus(sums.cr);

    const creditNormal = acc.classType === 'liability' || acc.classType === 'equity' || acc.classType === 'income';
    const rawNet = creditNormal ? sums.cr.minus(sums.dr) : sums.dr.minus(sums.cr);
    const line: StatementLine = {
      id: acc.id,
      code: acc.code,
      name: acc.name,
      classType: acc.classType,
      subType: acc.subType,
      debit: sums.dr.toFixed(2),
      credit: sums.cr.toFixed(2),
      netBalance: rawNet.toFixed(2),
    };
    tbRows.push(line);

    if (isCashOrBankAccount(acc)) {
      cashDr = cashDr.plus(sums.dr);
      cashCr = cashCr.plus(sums.cr);
      cashBookRows.push(line);
    }

    if (consolidated && isInterOfficeAccount(acc)) {
      eliminatedAccounts.push(line);
      // Assets are dr - cr, liabilities/equity are cr - dr; track signed Dr - Cr net for elimination check.
      eliminationNet = eliminationNet.plus(sums.dr).minus(sums.cr);
      continue;
    }

    if (acc.classType === 'income') {
      incomeRows.push(line);
      totalIncome = totalIncome.plus(rawNet);
    } else if (acc.classType === 'expense') {
      expenseRows.push(line);
      totalExpense = totalExpense.plus(rawNet);
    } else if (acc.classType === 'asset') {
      assetRows.push(line);
      totalAssets = totalAssets.plus(rawNet);
    } else if (acc.classType === 'liability') {
      liabilityRows.push(line);
      totalLiabilities = totalLiabilities.plus(rawNet);
    } else if (acc.classType === 'equity') {
      equityRows.push(line);
      totalEquity = totalEquity.plus(rawNet);
    }
  }

  const netSurplus = totalIncome.minus(totalExpense);
  const liabilitiesAndEquity = totalLiabilities.plus(totalEquity).plus(netSurplus);
  const cashNet = cashDr.minus(cashCr);

  return {
    mappingVersion,
    caSignoffStatus: 'pending CA/CS signature',
    consolidated,
    trialBalance: {
      rows: tbRows,
      totalDebit: tbDr.toFixed(2),
      totalCredit: tbCr.toFixed(2),
      isBalanced: tbDr.eq(tbCr),
    },
    profitAndLoss: {
      income: incomeRows,
      expense: expenseRows,
      totalIncome: totalIncome.toFixed(2),
      totalExpense: totalExpense.toFixed(2),
      netSurplus: netSurplus.toFixed(2),
    },
    balanceSheet: {
      assets: assetRows,
      liabilities: liabilityRows,
      equity: equityRows,
      currentYearSurplus: netSurplus.toFixed(2),
      totalAssets: totalAssets.toFixed(2),
      totalLiabilitiesAndEquity: liabilitiesAndEquity.toFixed(2),
      isBalanced: totalAssets.eq(liabilitiesAndEquity),
    },
    cashBankBook: {
      rows: cashBookRows,
      totalDebit: cashDr.toFixed(2),
      totalCredit: cashCr.toFixed(2),
      netBalance: cashNet.toFixed(2),
    },
    eliminations: {
      applied: consolidated,
      eliminatedAccounts,
      eliminationVariance: eliminationNet.toFixed(2),
      hasUnreconciledElimination: consolidated && !eliminationNet.isZero(),
    },
  };
}

export type CarryForwardJournalLine = {
  accountId: string;
  debit: string;
  credit: string;
  description: string;
};

export function computeFyCarryForwardLines(
  accounts: readonly StatementAccountInput[],
  journalSums: readonly StatementJournalSumInput[],
  retainedEarningsAccountId: string,
): {
  lines: CarryForwardJournalLine[];
  netSurplus: string;
  totalDebit: string;
  totalCredit: string;
} {
  const sumMap = new Map<string, { dr: InstanceType<typeof Decimal>; cr: InstanceType<typeof Decimal> }>();
  for (const row of journalSums) {
    const prev = sumMap.get(row.accountId) ?? { dr: new Decimal(0), cr: new Decimal(0) };
    sumMap.set(row.accountId, {
      dr: prev.dr.plus(row.debit),
      cr: prev.cr.plus(row.credit),
    });
  }

  const lines: CarryForwardJournalLine[] = [];
  let totalIncome = new Decimal(0);
  let totalExpense = new Decimal(0);
  let totalDr = new Decimal(0);
  let totalCr = new Decimal(0);

  for (const acc of accounts) {
    if (acc.classType !== 'income' && acc.classType !== 'expense') continue;
    const sums = sumMap.get(acc.id);
    if (!sums) continue;
    const netDrMinusCr = sums.dr.minus(sums.cr);
    if (netDrMinusCr.isZero()) continue;

    if (acc.classType === 'income') {
      totalIncome = totalIncome.plus(sums.cr.minus(sums.dr));
    } else {
      totalExpense = totalExpense.plus(netDrMinusCr);
    }

    // Close opposite to net balance so income/expense balance becomes 0.00.
    if (netDrMinusCr.gt(0)) {
      const amt = netDrMinusCr.toFixed(2);
      lines.push({ accountId: acc.id, debit: '0.00', credit: amt, description: `FY carry-forward close ${acc.code}` });
      totalCr = totalCr.plus(amt);
    } else {
      const amt = netDrMinusCr.abs().toFixed(2);
      lines.push({ accountId: acc.id, debit: amt, credit: '0.00', description: `FY carry-forward close ${acc.code}` });
      totalDr = totalDr.plus(amt);
    }
  }

  const netSurplus = totalIncome.minus(totalExpense);
  if (!netSurplus.isZero()) {
    if (netSurplus.gt(0)) {
      const amt = netSurplus.toFixed(2);
      lines.push({
        accountId: retainedEarningsAccountId,
        debit: '0.00',
        credit: amt,
        description: 'FY net surplus transfer to retained earnings',
      });
      totalCr = totalCr.plus(amt);
    } else {
      const amt = netSurplus.abs().toFixed(2);
      lines.push({
        accountId: retainedEarningsAccountId,
        debit: amt,
        credit: '0.00',
        description: 'FY net deficit transfer to retained earnings',
      });
      totalDr = totalDr.plus(amt);
    }
  }

  return {
    lines,
    netSurplus: netSurplus.toFixed(2),
    totalDebit: totalDr.toFixed(2),
    totalCredit: totalCr.toFixed(2),
  };
}

export function formatStatementCsv(
  statementKind: 'tb' | 'pl' | 'bs' | 'cashbook',
  statements: NidhiFinancialStatements,
  options?: { demoWatermark?: boolean; mode?: string; asOf?: string },
): { filename: string; csv: string } {
  let headers: string[];
  let rows: Array<Array<string | number>>;
  let filename: string;

  if (statementKind === 'pl') {
    filename = 'nidhi-profit-and-loss.csv';
    headers = ['Section', 'Code', 'Account', 'Debit', 'Credit', 'Net Balance'];
    rows = [
      ...statements.profitAndLoss.income.map((r) => ['Income', r.code, r.name, r.debit, r.credit, r.netBalance]),
      ...statements.profitAndLoss.expense.map((r) => ['Expense', r.code, r.name, r.debit, r.credit, r.netBalance]),
      ['Summary', '', 'Total Income', '', '', statements.profitAndLoss.totalIncome],
      ['Summary', '', 'Total Expense', '', '', statements.profitAndLoss.totalExpense],
      ['Summary', '', 'Net Surplus / (Deficit)', '', '', statements.profitAndLoss.netSurplus],
    ];
  } else if (statementKind === 'bs') {
    filename = 'nidhi-balance-sheet.csv';
    headers = ['Section', 'Code', 'Account', 'Debit', 'Credit', 'Net Balance'];
    rows = [
      ...statements.balanceSheet.assets.map((r) => ['Asset', r.code, r.name, r.debit, r.credit, r.netBalance]),
      ...statements.balanceSheet.liabilities.map((r) => ['Liability', r.code, r.name, r.debit, r.credit, r.netBalance]),
      ...statements.balanceSheet.equity.map((r) => ['Equity', r.code, r.name, r.debit, r.credit, r.netBalance]),
      ['Equity', '', 'Current Year Surplus', '', '', statements.balanceSheet.currentYearSurplus],
      ['Summary', '', 'Total Assets', '', '', statements.balanceSheet.totalAssets],
      ['Summary', '', 'Total Liabilities & Equity', '', '', statements.balanceSheet.totalLiabilitiesAndEquity],
    ];
  } else if (statementKind === 'cashbook') {
    filename = 'nidhi-cash-bank-book.csv';
    headers = ['Code', 'Account', 'SubType', 'Debit', 'Credit', 'Net Balance'];
    rows = [
      ...statements.cashBankBook.rows.map((r) => [r.code, r.name, r.subType ?? '', r.debit, r.credit, r.netBalance]),
      ['', 'Total Cash & Bank', '', statements.cashBankBook.totalDebit, statements.cashBankBook.totalCredit, statements.cashBankBook.netBalance],
    ];
  } else {
    filename = 'nidhi-trial-balance.csv';
    headers = ['Code', 'Account', 'Class', 'Debit', 'Credit', 'Net Balance'];
    rows = [
      ...statements.trialBalance.rows.map((r) => [r.code, r.name, r.classType, r.debit, r.credit, r.netBalance]),
      ['', 'Total', '', statements.trialBalance.totalDebit, statements.trialBalance.totalCredit, ''],
    ];
  }

  const rawCsv = formatCsvRows(headers, rows);
  const csv = options?.demoWatermark
    ? withNidhiDemoCsvWatermark(rawCsv, {
        mode: options.mode ?? 'hosted_demo',
        asOf: options.asOf ?? new Date().toISOString().slice(0, 10),
      })
    : rawCsv;

  return { filename, csv };
}
