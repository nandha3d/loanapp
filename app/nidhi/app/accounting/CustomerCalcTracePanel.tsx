'use client';

import { useState, type FormEvent } from 'react';
import type { en } from '@/i18n/en';

export default function CustomerCalcTracePanel({
  copy,
  businessDate,
  busy,
  send,
}: {
  copy: typeof en.nidhi;
  businessDate: string;
  busy: boolean;
  send: (payload: Record<string, unknown>, message?: string, preview?: (value: unknown) => void) => Promise<void>;
}) {
  const [traceKind, setTraceKind] = useState<'LOAN_REDUCING_BALANCE' | 'DEPOSIT' | 'WITHHOLDING_TDS'>('LOAN_REDUCING_BALANCE');
  const [traceResult, setTraceResult] = useState<Record<string, unknown> | null>(null);

  function handleRunTrace(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    if (traceKind === 'LOAN_REDUCING_BALANCE') {
      void send(
        {
          command: 'previewCalculationTrace',
          traceKind,
          principal: String(fd.get('principal') ?? '100000.00').trim(),
          annualRatePct: Number(fd.get('annualRatePct') ?? 14.75),
          tenureMonths: Number(fd.get('tenureMonths') ?? 12),
          startDate: String(fd.get('startDate') ?? businessDate),
        },
        undefined,
        (val) => setTraceResult((val as Record<string, unknown>) ?? null),
      );
      return;
    }

    if (traceKind === 'DEPOSIT') {
      const amount = String(fd.get('amount') ?? '100000.00').trim();
      const tenureMonths = Number(fd.get('tenureMonths') ?? 12);
      const rate = String(fd.get('annualRate') ?? '8.500000').trim();
      const calcMode = String(fd.get('calculation') ?? 'COMPOUND_QUARTERLY_ACTUAL_365');
      void send(
        {
          command: 'previewCalculationTrace',
          traceKind,
          openedOn: String(fd.get('openedOn') ?? businessDate),
          tenureMonths,
          amount,
          terms: {
            currency: 'INR',
            minimumMonths: 1,
            maximumMonths: 120,
            minimumAmount: '1000.00',
            maximumAmount: '10000000.00',
            rateBands: [{ minMonths: 1, maxMonths: 120, minAmount: '1000.00', maxAmount: '10000000.00', annualRate: rate }],
            calculation: calcMode,
            rounding: 'HALF_UP',
            contributionFrequency: 'LUMP_SUM',
            firstContribution: 'OPENING',
            payoutFrequency: 'MATURITY',
            monthEnd: 'PRESERVE_END',
            calendar: { version: 'cal-v1', holidays: [], nonWorkingWeekdays: [], maturityShift: 'NONE', contributionHolidays: 'INCLUDE' },
            partialContributions: false,
            earlyContributions: false,
            lateContributions: false,
            closurePolicyRef: 'cls-v1',
            taxPolicyRef: 'tax-v1',
            disclosureVersionRef: 'disc-v1',
          },
        },
        undefined,
        (val) => setTraceResult((val as Record<string, unknown>) ?? null),
      );
      return;
    }

    void send(
      {
        command: 'previewCalculationTrace',
        traceKind,
        grossAmount: String(fd.get('grossAmount') ?? '60000.00').trim(),
        priorGross: String(fd.get('priorGross') ?? '0.00').trim(),
        priorTax: '0.00',
        thresholdAmount: String(fd.get('thresholdAmount') ?? '50000.00').trim(),
        ratePct: String(fd.get('ratePct') ?? '10.000000').trim(),
        missingPanRatePct: String(fd.get('missingPanRatePct') ?? '20.000000').trim(),
        hasValidPan: fd.get('hasValidPan') === 'on',
        declaration15G15HVerified: fd.get('decl15gh') === 'on',
      },
      undefined,
      (val) => setTraceResult((val as Record<string, unknown>) ?? null),
    );
  }

  return (
    <section className="card workspace-panel" aria-labelledby="customer-calc-trace-title">
      <div className="card-header">
        <div>
          <h2 id="customer-calc-trace-title">{copy.customerCalcTraceTitle}</h2>
          <p className="workspace-muted">{copy.customerPendingCaSignoff}</p>
        </div>
      </div>

      <form className="workspace-form-grid" onSubmit={handleRunTrace}>
        <label className="workspace-field workspace-field--full">
          <span>{copy.customerTraceKindLabel}</span>
          <select
            className="form-control"
            value={traceKind}
            onChange={(e) => {
              setTraceKind(e.target.value as typeof traceKind);
              setTraceResult(null);
            }}
          >
            <option value="LOAN_REDUCING_BALANCE">LOAN_REDUCING_BALANCE</option>
            <option value="DEPOSIT">DEPOSIT</option>
            <option value="WITHHOLDING_TDS">WITHHOLDING_TDS</option>
          </select>
        </label>

        {traceKind === 'LOAN_REDUCING_BALANCE' && (
          <>
            <label className="workspace-field">
              <span>{copy.requestedPrincipal}</span>
              <input name="principal" className="form-control" defaultValue="100000.00" required />
            </label>
            <label className="workspace-field">
              <span>{copy.annualRatePct}</span>
              <input name="annualRatePct" type="number" step="0.01" className="form-control" defaultValue="14.75" required />
            </label>
            <label className="workspace-field">
              <span>{copy.tenureMonths}</span>
              <input name="tenureMonths" type="number" min={1} max={120} className="form-control" defaultValue={12} required />
            </label>
            <label className="workspace-field">
              <span>{copy.opsValueDate}</span>
              <input name="startDate" type="date" className="form-control" defaultValue={businessDate} required />
            </label>
          </>
        )}

        {traceKind === 'DEPOSIT' && (
          <>
            <label className="workspace-field">
              <span>{copy.requestedPrincipal}</span>
              <input name="amount" className="form-control" defaultValue="100000.00" required />
            </label>
            <label className="workspace-field">
              <span>{copy.annualRatePct}</span>
              <input name="annualRate" className="form-control" defaultValue="8.500000" required />
            </label>
            <label className="workspace-field">
              <span>{copy.tenureMonths}</span>
              <input name="tenureMonths" type="number" min={1} max={120} className="form-control" defaultValue={12} required />
            </label>
            <label className="workspace-field">
              <span>{copy.opsValueDate}</span>
              <input name="openedOn" type="date" className="form-control" defaultValue={businessDate} required />
            </label>
            <label className="workspace-field workspace-field--full">
              <span>{copy.customerTraceKindLabel}</span>
              <select name="calculation" className="form-control" defaultValue="COMPOUND_QUARTERLY_ACTUAL_365">
                <option value="COMPOUND_QUARTERLY_ACTUAL_365">COMPOUND_QUARTERLY_ACTUAL_365</option>
                <option value="SIMPLE_ACTUAL_365">SIMPLE_ACTUAL_365</option>
                <option value="SIMPLE_EQUAL_MONTHS">SIMPLE_EQUAL_MONTHS</option>
              </select>
            </label>
          </>
        )}

        {traceKind === 'WITHHOLDING_TDS' && (
          <>
            <label className="workspace-field">
              <span>{copy.quoteTotalDue}</span>
              <input name="grossAmount" className="form-control" defaultValue="60000.00" required />
            </label>
            <label className="workspace-field">
              <span>{copy.customerWithholdingThreshold}</span>
              <input name="thresholdAmount" className="form-control" defaultValue="50000.00" required />
            </label>
            <label className="workspace-field">
              <span>{copy.customerWithholdingRate}</span>
              <input name="ratePct" className="form-control" defaultValue="10.000000" required />
            </label>
            <label className="workspace-field">
              <span>{copy.customerWithholdingMissingPanRate}</span>
              <input name="missingPanRatePct" className="form-control" defaultValue="20.000000" required />
            </label>
            <label className="workspace-inline-form">
              <input name="hasValidPan" type="checkbox" defaultChecked />
              <span>PAN</span>
            </label>
            <label className="workspace-inline-form">
              <input name="decl15gh" type="checkbox" />
              <span>15G / 15H</span>
            </label>
          </>
        )}

        <div className="workspace-form-actions">
          <button type="submit" className="btn btn-primary" disabled={busy}>{copy.customerRunTraceBtn}</button>
        </div>
      </form>

      {traceResult && (
        <div className="workspace-subtable">
          <dl className="workspace-kv-list">
            <div><dt>{copy.customerTraceKindLabel}</dt><dd>{String(traceResult.kind ?? '-')}</dd></div>
            <div><dt>{copy.customerTraceHashLabel}</dt><dd><code>{String(traceResult.traceHash ?? '-').slice(0, 20)}...</code></dd></div>
            {typeof traceResult.totalPayable === 'string' && (
              <div><dt>{copy.quoteTotalPayable}</dt><dd>{traceResult.totalPayable}</dd></div>
            )}
            {typeof traceResult.grossInterest === 'string' && (
              <div><dt>{copy.quoteInterestDue}</dt><dd>{traceResult.grossInterest}</dd></div>
            )}
            {typeof traceResult.netAmount === 'string' && (
              <div><dt>{copy.netPayable}</dt><dd>{traceResult.netAmount} ({String(traceResult.reason ?? '')})</dd></div>
            )}
          </dl>
          {Array.isArray(traceResult.steps) && traceResult.steps.length > 0 && (
            <div className="table-container workspace-subtable">
              <table className="table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>{copy.opsValueDate}</th>
                    <th>{copy.quoteOpeningPrincipal}</th>
                    <th>{copy.quoteInterestDue}</th>
                    <th>{copy.quoteTotalDue}</th>
                  </tr>
                </thead>
                <tbody>
                  {(traceResult.steps as Array<Record<string, unknown>>).map((step, idx) => (
                    <tr key={idx}>
                      <td>{String(step.stepNo ?? step.instalmentNo ?? idx + 1)}</td>
                      <td>{String(step.toDate ?? step.dueDate ?? '-')}</td>
                      <td>{String(step.principalBase ?? step.openingPrincipal ?? '-')}</td>
                      <td>{String(step.periodInterest ?? step.interestComponent ?? '-')}</td>
                      <td>{String(step.cumulativeInterest ?? step.totalDue ?? '-')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
