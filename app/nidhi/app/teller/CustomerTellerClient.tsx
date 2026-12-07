'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_TELLER_API_PATH } from '@/lib/nidhi/edition';

const DENOMINATIONS = [2000, 500, 200, 100, 50, 20, 10, 5, 2, 1] as const;

type TellerData = {
  summary: {
    activeSessionStatus: string;
    openingBalance: string;
    expectedClosing: string;
    pendingCheques: number;
  };
  sessions: {
    id: string;
    businessDate: string;
    status: string;
    openingBalance: string;
    receiptsIn: string;
    disbursalsOut: string;
    expectedClosing: string;
    countedClosing: string | null;
    variance: string | null;
    receiptCount: number;
  }[];
  movements: {
    id: string;
    businessDate: string;
    direction: string;
    amount: string;
    balanceBefore: string;
    balanceAfter: string;
  }[];
  cheques: {
    id: string;
    chequeNumber: string;
    bankName: string;
    chequeDate: string;
    targetType: string;
    amount: string;
    status: string;
    returnReason: string | null;
  }[];
};

export default function CustomerTellerClient({
  copy,
  language,
  activeBranchId,
  businessDate,
  reviewerRole,
  data,
}: {
  copy: typeof en.nidhi;
  language: string;
  activeBranchId: string;
  businessDate: string;
  reviewerRole: 'maker' | 'checker' | null;
  data: TellerData;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();
  const [preview, setPreview] = useState<Record<string, unknown> | null>(null);
  const numbers = new Intl.NumberFormat(language);

  async function postTeller(payload: Record<string, unknown>, isPreview = false) {
    setBusy(true);
    setNotice(undefined);
    try {
      const res = await fetch(NIDHI_CUSTOMER_TELLER_API_PATH, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-branch-id': activeBranchId,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || copy.readError);
      if (isPreview) {
        setPreview((json.data as Record<string, unknown>) ?? null);
      } else {
        setNotice({ error: false, message: copy.dividendSaved });
        router.refresh();
      }
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.readError });
    } finally {
      setBusy(false);
    }
  }

  function handlePreview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    const counts = DENOMINATIONS.map((denomination) => ({
      denomination,
      pieceCount: Math.max(0, Number(fd.get(`denom_${denomination}`) ?? 0)),
    }));
    void postTeller(
      {
        command: 'previewDayClose',
        businessDate: String(fd.get('businessDate') ?? businessDate),
        counts,
      },
      true,
    );
  }

  return (
    <div className="workspace-stack">
      {notice && (
        <p className={notice.error ? 'workspace-alert workspace-alert--error' : 'workspace-alert workspace-alert--ok'} role="status">
          {notice.message}
        </p>
      )}

      <section className="workspace-metrics" aria-label={copy.tellerWorkbench}>
        <article className="card workspace-metric">
          <span className="material-icons-outlined" aria-hidden="true">point_of_sale</span>
          <div><h2 className="stat-label">{copy.statusLabel}</h2><p className="stat-value">{data.summary.activeSessionStatus}</p></div>
        </article>
        <article className="card workspace-metric">
          <span className="material-icons-outlined" aria-hidden="true">account_balance</span>
          <div><h2 className="stat-label">{copy.tellerBalance}</h2><p className="stat-value">{data.summary.expectedClosing}</p></div>
        </article>
        <article className="card workspace-metric">
          <span className="material-icons-outlined" aria-hidden="true">payments</span>
          <div><h2 className="stat-label">{copy.customerCashMovementsTitle}</h2><p className="stat-value">{numbers.format(data.movements.length)}</p></div>
        </article>
        <article className="card workspace-metric">
          <span className="material-icons-outlined" aria-hidden="true">fact_check</span>
          <div><h2 className="stat-label">{copy.chequeNumber}</h2><p className="stat-value">{numbers.format(data.summary.pendingCheques)}</p></div>
        </article>
      </section>

      <div className="workspace-grid-2">
        <section className="card workspace-panel" aria-labelledby="customer-teller-session-title">
          <div className="card-header">
            <h2 id="customer-teller-session-title">{copy.customerTellerSessionTitle}</h2>
          </div>
          {reviewerRole ? (
            <form
              className="workspace-form-grid"
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                const opening = String(fd.get('openingBalance') ?? '').trim();
                void postTeller({
                  command: 'openSession',
                  businessDate: String(fd.get('businessDate') ?? businessDate),
                  ...(opening ? { openingBalance: opening } : {}),
                });
              }}
            >
              <label className="workspace-field">
                <span>{copy.opsValueDate}</span>
                <input name="businessDate" type="date" className="form-control" defaultValue={businessDate} required />
              </label>
              <label className="workspace-field">
                <span>{copy.tellerBalance}</span>
                <input name="openingBalance" className="form-control" defaultValue="0.00" />
              </label>
              <div className="workspace-form-actions">
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {copy.openSessionBtn}
                </button>
              </div>
            </form>
          ) : (
            <p className="workspace-muted">{copy.customerMakerRequiredNote}</p>
          )}
        </section>

        <section className="card workspace-panel" aria-labelledby="customer-day-close-preview-title">
          <div className="card-header">
            <h2 id="customer-day-close-preview-title">{copy.customerDayClosePreviewTitle}</h2>
          </div>
          {reviewerRole ? (
            <form className="workspace-form-grid" onSubmit={handlePreview}>
              <label className="workspace-field workspace-field--full">
                <span>{copy.opsValueDate}</span>
                <input name="businessDate" type="date" className="form-control" defaultValue={businessDate} required />
              </label>
              {DENOMINATIONS.map((d) => (
                <label className="workspace-field" key={d}>
                  <span>{d}</span>
                  <input name={`denom_${d}`} type="number" min={0} step={1} defaultValue={0} className="form-control" />
                </label>
              ))}
              <div className="workspace-form-actions">
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {copy.previewDayCloseBtn}
                </button>
              </div>
            </form>
          ) : (
            <p className="workspace-muted">{copy.customerMakerRequiredNote}</p>
          )}
          {preview && (
            <dl className="workspace-kv-list workspace-subtable">
              <div><dt>{copy.tellerBalance}</dt><dd>{String(preview.expectedClosing ?? '-')}</dd></div>
              <div><dt>{copy.netPayable}</dt><dd>{String(preview.countedClosing ?? '-')}</dd></div>
              <div><dt>{copy.netDelta}</dt><dd>{String(preview.variance ?? '0.00')}</dd></div>
            </dl>
          )}
        </section>
      </div>

      <div className="workspace-grid-2">
        <section className="card workspace-panel" aria-labelledby="customer-cheque-register-title">
          <div className="card-header">
            <h2 id="customer-cheque-register-title">{copy.customerChequeRegisterTitle}</h2>
          </div>
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>{copy.chequeNumber}</th>
                  <th>{copy.netPayable}</th>
                  <th>{copy.statusLabel}</th>
                </tr>
              </thead>
              <tbody>
                {data.cheques.length === 0 ? (
                  <tr><td colSpan={3}>{copy.customerNoCheques}</td></tr>
                ) : data.cheques.map((c) => (
                  <tr key={c.id}>
                    <td>{c.chequeNumber} ({c.bankName})</td>
                    <td>{c.amount}</td>
                    <td>{c.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card workspace-panel" aria-labelledby="customer-cash-movements-title">
          <div className="card-header">
            <h2 id="customer-cash-movements-title">{copy.customerCashMovementsTitle}</h2>
          </div>
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>{copy.opsValueDate}</th>
                  <th>{copy.netPayable}</th>
                  <th>{copy.tellerBalance}</th>
                </tr>
              </thead>
              <tbody>
                {data.movements.length === 0 ? (
                  <tr><td colSpan={3}>{copy.customerNoMovements}</td></tr>
                ) : data.movements.map((m) => (
                  <tr key={m.id}>
                    <td>{m.businessDate} ({m.direction})</td>
                    <td>{m.amount}</td>
                    <td>{m.balanceAfter}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
