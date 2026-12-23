'use client';

import { useState, useSyncExternalStore, type FormEvent } from 'react';
import type { en } from '@/i18n/en';
import { NIDHI_AUTH_RESET_COMMAND_PATH } from '@/lib/nidhi/edition';

const noopSubscribe = () => () => {};

export default function ForgotPasswordForm({ copy }: { copy: typeof en.nidhi }) {
  const ready = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    setPending(true);
    setNotice(undefined);
    try {
      const res = await fetch(NIDHI_AUTH_RESET_COMMAND_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          command: 'requestReset',
          identifier: String(fd.get('identifier') ?? '').trim(),
        }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) throw new Error(payload?.error || copy.readError);
      const sandboxCode = payload?.data?.sandboxCode as string | undefined;
      setNotice({
        error: false,
        message: sandboxCode
          ? `${copy.resetSentNotice} (${sandboxCode})`
          : copy.resetSentNotice,
      });
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.readError });
    } finally {
      setPending(false);
    }
  }

  return (
    <form method="post" onSubmit={onSubmit} aria-busy={pending} data-hydrated={ready ? '1' : '0'}>
      {notice && (
        <p role="status" className={notice.error ? 'nidhi-error' : 'nidhi-status'}>
          {notice.message}
        </p>
      )}
      <div className="form-group">
        <label className="form-label" htmlFor="nidhi-fp-identifier">
          {copy.identifierLabel}
        </label>
        <input
          id="nidhi-fp-identifier"
          name="identifier"
          className="form-control"
          autoComplete="username"
          required
        />
      </div>
      <button type="submit" className="btn btn-primary nidhi-submit" disabled={pending || !ready}>
        {copy.sendResetCodeBtn}
      </button>
    </form>
  );
}
