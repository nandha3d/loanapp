'use client';

import { useEffect, useState, type FormEvent } from 'react';
import PasswordInput from '@/components/ui/PasswordInput';
import type { en } from '@/i18n/en';
import { NIDHI_AUTH_RESET_COMMAND_PATH } from '@/lib/nidhi/edition';

export default function ResetPasswordForm({
  copy,
  initialIdentifier,
  initialCode,
}: {
  copy: typeof en.nidhi;
  initialIdentifier: string;
  initialCode: string;
}) {
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();

  useEffect(() => {
    setReady(true);
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fd = new FormData(form);
    setPending(true);
    setNotice(undefined);
    try {
      const res = await fetch(NIDHI_AUTH_RESET_COMMAND_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          command: 'completeReset',
          identifier: String(fd.get('identifier') ?? '').trim(),
          code: String(fd.get('code') ?? '').trim(),
          newPassword: String(fd.get('newPassword') ?? ''),
        }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) throw new Error(payload?.error || copy.readError);
      form.reset();
      setNotice({ error: false, message: copy.resetSuccessNotice });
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
        <label className="form-label" htmlFor="nidhi-rp-identifier">
          {copy.identifierLabel}
        </label>
        <input
          id="nidhi-rp-identifier"
          name="identifier"
          className="form-control"
          defaultValue={initialIdentifier}
          autoComplete="username"
          required
        />
      </div>
      <div className="form-group">
        <label className="form-label" htmlFor="nidhi-rp-code">
          {copy.recoveryCodeLabel}
        </label>
        <input
          id="nidhi-rp-code"
          name="code"
          className="form-control"
          defaultValue={initialCode}
          autoComplete="one-time-code"
          required
        />
      </div>
      <div className="form-group">
        <label className="form-label" htmlFor="nidhi-rp-password">
          {copy.newPasswordLabel}
        </label>
        <PasswordInput
          id="nidhi-rp-password"
          name="newPassword"
          minLength={8}
          className="form-control"
          autoComplete="new-password"
          required
        />
      </div>
      <button type="submit" className="btn btn-primary nidhi-submit" disabled={pending || !ready}>
        {copy.resetPasswordBtn}
      </button>
    </form>
  );
}
