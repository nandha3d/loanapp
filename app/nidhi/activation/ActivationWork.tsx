'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { en } from '@/i18n/en';
import { NIDHI_ACTIVATION_COMMAND_PATH } from '@/lib/nidhi/edition';

export default function ActivationWork({ copy }: { copy: typeof en.nidhi }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();

  async function submit(event: FormEvent<HTMLFormElement>, build: (fd: FormData) => object) {
    event.preventDefault();
    const form = event.currentTarget;
    setPending(true);
    setNotice(undefined);
    try {
      const res = await fetch(NIDHI_ACTIVATION_COMMAND_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(build(new FormData(form))),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) throw new Error(payload?.error || copy.readError);
      const data = payload?.data;
      setNotice({
        error: false,
        message: data?.code
          ? `${data.name} (${data.code})`
          : data?.periodKey
            ? `${data.periodKey} (${data.coaCount})`
            : copy.dividendSaved,
      });
      form.reset();
      router.refresh();
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.readError });
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="card nidhi-policy-list" aria-labelledby="nidhi-activation-work-title">
      <div className="card-header">
        <h2 id="nidhi-activation-work-title">{copy.createBranchTitle}</h2>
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
              command: 'createSandboxBranch',
              name: String(fd.get('name') ?? '').trim(),
              code: String(fd.get('code') ?? '').trim(),
            }))
          }
        >
          <h3>{copy.createBranchTitle}</h3>
          <label className="nidhi-field">
            <span>{copy.branchNameLabel}</span>
            <input name="name" className="form-control" required />
          </label>
          <label className="nidhi-field">
            <span>{copy.branchCodeLabel}</span>
            <input name="code" className="form-control" required />
          </label>
          <button type="submit" className="btn btn-primary" disabled={pending}>
            {copy.createBranchBtn}
          </button>
        </form>

        <form
          className="nidhi-form-card"
          onSubmit={(e) => submit(e, () => ({ command: 'ensureOpenPeriodAndCoa' }))}
        >
          <h3>{copy.ensureAccountingBtn}</h3>
          <button type="submit" className="btn btn-secondary" disabled={pending}>
            {copy.ensureAccountingBtn}
          </button>
        </form>
      </div>
    </section>
  );
}
