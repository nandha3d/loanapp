'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { en } from '@/i18n/en';
import { NIDHI_TELLER_COMMAND_PATH } from '@/lib/nidhi/edition';

const INR_DENOMINATIONS = [2000, 500, 200, 100, 50, 20, 10, 5, 2, 1] as const;

type Props = {
  reviewer: 'maker' | 'checker';
  branchId: string;
  today: string;
  copy: typeof en.nidhi;
};

function readDenominationCounts(fd: FormData) {
  return INR_DENOMINATIONS.map((denomination) => ({
    denomination,
    pieceCount: Math.max(0, Math.floor(Number(fd.get(`denom_${denomination}`) ?? 0))),
  }));
}

export default function TellerWork({ reviewer, branchId, today, copy }: Props) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();

  async function submit(event: FormEvent<HTMLFormElement>, build: (fd: FormData) => object) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    setPending(true);
    setNotice(undefined);
    try {
      const response = await fetch(NIDHI_TELLER_COMMAND_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-branch-id': branchId },
        body: JSON.stringify(build(fd)),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error || copy.readError);
      const data = payload?.data;
      const msg = data?.countedCash !== undefined
        ? `${data.status ?? ''} | ₹${data.countedCash} (Δ ₹${data.variance ?? '0.00'})`.trim()
        : data?.status
          ? `${data.status}`
          : copy.dividendSaved;
      setNotice({ error: false, message: msg });
      router.refresh();
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.readError });
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="card nidhi-policy-list" aria-labelledby="nidhi-teller-work-title">
      <div className="card-header">
        <h2 id="nidhi-teller-work-title">{copy.tellerWorkbench}</h2>
      </div>
      {notice && (
        <p className={notice.error ? 'nidhi-error' : 'nidhi-status'} role="status">
          {notice.message}
        </p>
      )}
      <div className="nidhi-work-grid">
        <form
          className="nidhi-form-card"
          onSubmit={(e) =>
            submit(e, (fd) => ({
              command: 'openSession',
              businessDate: String(fd.get('businessDate') ?? today),
              openingBalance: String(fd.get('openingBalance') ?? '').trim() || undefined,
            }))
          }
        >
          <h3>{copy.openSessionBtn}</h3>
          <label className="nidhi-field">
            <span>{copy.opsValueDate}</span>
            <input name="businessDate" type="date" className="form-control" defaultValue={today} required />
          </label>
          <label className="nidhi-field">
            <span>{copy.tellerBalance}</span>
            <input name="openingBalance" className="form-control" placeholder="0.00" />
          </label>
          <button type="submit" className="btn btn-primary" disabled={pending}>
            {copy.openSessionBtn}
          </button>
        </form>

        <form
          className="nidhi-form-card"
          onSubmit={(e) =>
            submit(e, (fd) => ({
              command: 'previewDayClose',
              businessDate: String(fd.get('businessDate') ?? today),
              counts: readDenominationCounts(fd),
            }))
          }
        >
          <h3>{copy.previewDayCloseBtn}</h3>
          <label className="nidhi-field">
            <span>{copy.opsValueDate}</span>
            <input name="businessDate" type="date" className="form-control" defaultValue={today} required />
          </label>
          <div className="nidhi-denom-grid">
            {INR_DENOMINATIONS.map((d) => (
              <label key={d} className="nidhi-field">
                <span>₹{d}</span>
                <input name={`denom_${d}`} type="number" min={0} className="form-control" defaultValue={0} required />
              </label>
            ))}
          </div>
          <button type="submit" className="btn btn-secondary" disabled={pending}>
            {copy.previewDayCloseBtn}
          </button>
        </form>

        {reviewer === 'checker' && (
          <>
            <form
              className="nidhi-form-card"
              onSubmit={(e) =>
                submit(e, (fd) => {
                  const remarks = String(fd.get('remarks') ?? '').trim();
                  return {
                    command: 'executeDayClose',
                    businessDate: String(fd.get('businessDate') ?? today),
                    closeDecisionId: String(fd.get('closeDecisionId') ?? '').trim(),
                    counts: readDenominationCounts(fd),
                    ...(remarks ? { remarks } : {}),
                  };
                })
              }
            >
              <h3>{copy.dayCloseBtn}</h3>
              <label className="nidhi-field">
                <span>{copy.opsValueDate}</span>
                <input name="businessDate" type="date" className="form-control" defaultValue={today} required />
              </label>
              <label className="nidhi-field">
                <span>{copy.dividendDecision}</span>
                <input name="closeDecisionId" className="form-control" required />
              </label>
              <div className="nidhi-denom-grid">
                {INR_DENOMINATIONS.map((d) => (
                  <label key={d} className="nidhi-field">
                    <span>₹{d}</span>
                    <input name={`denom_${d}`} type="number" min={0} className="form-control" defaultValue={0} required />
                  </label>
                ))}
              </div>
              <label className="nidhi-field">
                <span>{copy.remarksLabel}</span>
                <input name="remarks" className="form-control" maxLength={255} />
              </label>
              <button type="submit" className="btn btn-primary" disabled={pending}>
                {copy.dayCloseBtn}
              </button>
            </form>

            <form
              className="nidhi-form-card"
              onSubmit={(e) =>
                submit(e, (fd) => ({
                  command: 'approveCashVarianceClose',
                  businessDate: String(fd.get('businessDate') ?? today),
                  closeDecisionId: String(fd.get('closeDecisionId') ?? '').trim(),
                  counts: readDenominationCounts(fd),
                  remarks: String(fd.get('remarks') ?? '').trim(),
                }))
              }
            >
              <h3>{copy.approveCashVarianceBtn}</h3>
              <label className="nidhi-field">
                <span>{copy.opsValueDate}</span>
                <input name="businessDate" type="date" className="form-control" defaultValue={today} required />
              </label>
              <label className="nidhi-field">
                <span>{copy.dividendDecision}</span>
                <input name="closeDecisionId" className="form-control" required />
              </label>
              <div className="nidhi-denom-grid">
                {INR_DENOMINATIONS.map((d) => (
                  <label key={d} className="nidhi-field">
                    <span>₹{d}</span>
                    <input name={`denom_${d}`} type="number" min={0} className="form-control" defaultValue={0} required />
                  </label>
                ))}
              </div>
              <label className="nidhi-field">
                <span>{copy.remarksLabel}</span>
                <input name="remarks" className="form-control" maxLength={255} required />
              </label>
              <button type="submit" className="btn btn-primary" disabled={pending}>
                {copy.approveCashVarianceBtn}
              </button>
            </form>

            <form
              className="nidhi-form-card"
              onSubmit={(e) =>
                submit(e, (fd) => ({
                  command: 'reopenBusinessDay',
                  businessDate: String(fd.get('businessDate') ?? today),
                  reopenDecisionId: String(fd.get('reopenDecisionId') ?? '').trim(),
                  reason: String(fd.get('reason') ?? '').trim(),
                }))
              }
            >
              <h3>{copy.reopenDayBtn}</h3>
              <label className="nidhi-field">
                <span>{copy.opsValueDate}</span>
                <input name="businessDate" type="date" className="form-control" defaultValue={today} required />
              </label>
              <label className="nidhi-field">
                <span>{copy.reopenDecisionId}</span>
                <input name="reopenDecisionId" className="form-control" required />
              </label>
              <label className="nidhi-field">
                <span>{copy.reopenReasonLabel}</span>
                <input name="reason" className="form-control" maxLength={255} required />
              </label>
              <button type="submit" className="btn btn-secondary" disabled={pending}>
                {copy.reopenDayBtn}
              </button>
            </form>
          </>
        )}
      </div>
    </section>
  );
}
