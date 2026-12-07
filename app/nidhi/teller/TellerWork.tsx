'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { en } from '@/i18n/en';
import { NIDHI_TELLER_COMMAND_PATH } from '@/lib/nidhi/edition';

type Props = {
  reviewer: 'maker' | 'checker';
  branchId: string;
  today: string;
  copy: typeof en.nidhi;
};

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
      setNotice({
        error: false,
        message: data?.status ? `${data.status}` : copy.dividendSaved,
      });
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

        {reviewer === 'checker' && (
          <form
            className="nidhi-form-card"
            onSubmit={(e) =>
              submit(e, (fd) => ({
                command: 'executeDayClose',
                businessDate: String(fd.get('businessDate') ?? today),
                closeDecisionId: String(fd.get('closeDecisionId') ?? '').trim(),
                counts: [
                  {
                    denomination: 500,
                    pieceCount: Number(fd.get('notes500') ?? 0),
                  },
                ],
              }))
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
            <label className="nidhi-field">
              <span>₹500</span>
              <input name="notes500" type="number" min={0} className="form-control" defaultValue={0} required />
            </label>
            <button type="submit" className="btn btn-primary" disabled={pending}>
              {copy.dayCloseBtn}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
