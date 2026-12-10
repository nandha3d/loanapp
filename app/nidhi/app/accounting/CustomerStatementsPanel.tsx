'use client';

import { useState } from 'react';
import type { en } from '@/i18n/en';
import type { NidhiFinancialStatements, StatementLine } from '@/lib/accounting/nidhiStatements';
import { NIDHI_CUSTOMER_FINANCE_API_PATH } from '@/lib/nidhi/edition';

function StatementTable({
  copy,
  rows,
}: {
  copy: typeof en.nidhi;
  rows: StatementLine[];
}) {
  return (
    <div className="table-container workspace-subtable">
      <table className="table">
        <thead>
          <tr>
            <th>{copy.customerAccountCodeLabel}</th>
            <th>{copy.customerAccountNameLabel}</th>
            <th>{copy.customerAccountClassLabel}</th>
            <th>{copy.customerDebitLabel}</th>
            <th>{copy.customerCreditLabel}</th>
            <th>{copy.customerNetBalanceLabel}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>{row.code}</td>
              <td>{row.name}</td>
              <td>{row.classType}</td>
              <td>{row.debit}</td>
              <td>{row.credit}</td>
              <td>{row.netBalance}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function CustomerStatementsPanel({
  copy,
  activeBranchId,
  asOf,
  canExport,
  statements,
  consolidatedStatements,
}: {
  copy: typeof en.nidhi;
  activeBranchId: string;
  asOf: string;
  canExport: boolean;
  statements: NidhiFinancialStatements;
  consolidatedStatements: NidhiFinancialStatements | null;
}) {
  const [consolidated, setConsolidated] = useState(false);
  const [subView, setSubView] = useState<'pl' | 'bs' | 'cashbook' | 'tb'>('pl');
  const active = consolidated && consolidatedStatements ? consolidatedStatements : statements;

  function statementCsvUrl(kind: 'tb' | 'pl' | 'bs' | 'cashbook') {
    return `${NIDHI_CUSTOMER_FINANCE_API_PATH}?${new URLSearchParams({
      asOf,
      format: 'csv',
      statement: kind,
      branchId: activeBranchId,
      ...(consolidated && consolidatedStatements ? { consolidated: '1' } : {}),
    })}`;
  }

  return (
    <section className="card workspace-panel" aria-labelledby="customer-statements-title">
      <div className="card-header">
        <div>
          <h2 id="customer-statements-title">{copy.customerStatementsTab}</h2>
          <p className="workspace-muted">
            {copy.customerMappingVersionLabel}: <code>{active.mappingVersion}</code> &middot; {copy.customerPendingCaSignoff}
          </p>
        </div>
        <div className="workspace-filters">
          {consolidatedStatements && (
            <label className="workspace-inline-form">
              <input
                type="checkbox"
                checked={consolidated}
                onChange={(e) => setConsolidated(e.target.checked)}
              />
              <span>{copy.customerConsolidatedToggle}</span>
            </label>
          )}
          {canExport && (
            <a className="btn btn-secondary btn-sm" href={statementCsvUrl(subView)}>
              {copy.customerDownloadCsvBtn}
            </a>
          )}
        </div>
      </div>

      <div className="workspace-row-actions">
        <button
          type="button"
          className={`btn btn-sm ${subView === 'pl' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setSubView('pl')}
        >
          {copy.customerProfitAndLossTitle}
        </button>
        <button
          type="button"
          className={`btn btn-sm ${subView === 'bs' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setSubView('bs')}
        >
          {copy.customerBalanceSheetTitle}
        </button>
        <button
          type="button"
          className={`btn btn-sm ${subView === 'cashbook' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setSubView('cashbook')}
        >
          {copy.customerCashBankBookTitle}
        </button>
        <button
          type="button"
          className={`btn btn-sm ${subView === 'tb' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setSubView('tb')}
        >
          {copy.customerTrialBalanceTitle}
        </button>
      </div>

      {subView === 'pl' && (
        <div className="workspace-subtable">
          <dl className="workspace-kv-list">
            <div><dt>{copy.customerTotalIncomeLabel}</dt><dd>{active.profitAndLoss.totalIncome}</dd></div>
            <div><dt>{copy.customerTotalExpenseLabel}</dt><dd>{active.profitAndLoss.totalExpense}</dd></div>
            <div><dt>{copy.customerNetSurplusLabel}</dt><dd>{active.profitAndLoss.netSurplus}</dd></div>
          </dl>
          <StatementTable copy={copy} rows={[...active.profitAndLoss.income, ...active.profitAndLoss.expense]} />
        </div>
      )}

      {subView === 'bs' && (
        <div className="workspace-subtable">
          <dl className="workspace-kv-list">
            <div><dt>{copy.customerTotalAssetsLabel}</dt><dd>{active.balanceSheet.totalAssets}</dd></div>
            <div><dt>{copy.customerCurrentYearSurplus}</dt><dd>{active.balanceSheet.currentYearSurplus}</dd></div>
            <div><dt>{copy.customerTotalLiabEquityLabel}</dt><dd>{active.balanceSheet.totalLiabilitiesAndEquity}</dd></div>
            <div>
              <dt>{copy.statusLabel}</dt>
              <dd>{active.balanceSheet.isBalanced ? copy.customerBalancedLabel : copy.customerUnbalancedLabel}</dd>
            </div>
          </dl>
          <StatementTable
            copy={copy}
            rows={[...active.balanceSheet.assets, ...active.balanceSheet.liabilities, ...active.balanceSheet.equity]}
          />
        </div>
      )}

      {subView === 'cashbook' && (
        <div className="workspace-subtable">
          <dl className="workspace-kv-list">
            <div><dt>{copy.customerDebitLabel}</dt><dd>{active.cashBankBook.totalDebit}</dd></div>
            <div><dt>{copy.customerCreditLabel}</dt><dd>{active.cashBankBook.totalCredit}</dd></div>
            <div><dt>{copy.customerNetBalanceLabel}</dt><dd>{active.cashBankBook.netBalance}</dd></div>
          </dl>
          <StatementTable copy={copy} rows={active.cashBankBook.rows} />
        </div>
      )}

      {subView === 'tb' && (
        <div className="workspace-subtable">
          <dl className="workspace-kv-list">
            <div><dt>{copy.customerDebitLabel}</dt><dd>{active.trialBalance.totalDebit}</dd></div>
            <div><dt>{copy.customerCreditLabel}</dt><dd>{active.trialBalance.totalCredit}</dd></div>
            <div>
              <dt>{copy.statusLabel}</dt>
              <dd>{active.trialBalance.isBalanced ? copy.customerBalancedLabel : copy.customerUnbalancedLabel}</dd>
            </div>
          </dl>
          <StatementTable copy={copy} rows={active.trialBalance.rows} />
        </div>
      )}

      {active.eliminations.applied && (
        <div className="workspace-subtable">
          <dl className="workspace-kv-list">
            <div><dt>{copy.customerConsolidatedToggle}</dt><dd>{active.eliminations.eliminatedAccounts.length}</dd></div>
            <div><dt>{copy.customerEliminationVariance}</dt><dd>{active.eliminations.eliminationVariance}</dd></div>
          </dl>
        </div>
      )}
    </section>
  );
}
