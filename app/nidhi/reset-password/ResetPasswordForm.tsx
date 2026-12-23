'use client';

import { useState, useSyncExternalStore, type FormEvent } from 'react';
import Image from 'next/image';
import PasswordInput from '@/components/ui/PasswordInput';
import type { en } from '@/i18n/en';
import { NIDHI_AUTH_RESET_COMMAND_PATH } from '@/lib/nidhi/edition';

const noopSubscribe = () => () => {};

export default function ResetPasswordForm({
  copy,
  settings,
  initialIdentifier,
  initialCode,
}: {
  copy: typeof en.nidhi;
  settings: typeof en.settings;
  initialIdentifier: string;
  initialCode: string;
}) {
  const ready = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();
  const [setup, setSetup] = useState<{ qrCodeUrl: string; secret: string; setupToken: string }>();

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
          ...(setup ? {
            authenticator: { setupToken: setup.setupToken, code: String(fd.get('authenticatorCode') ?? '') },
          } : {}),
        }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) throw new Error(payload?.error || copy.readError);
      if (payload?.data?.authenticatorSetup) {
        setSetup(payload.data.authenticatorSetup);
        return;
      }
      setSetup(undefined);
      form.reset();
      setNotice({ error: false, message: copy.resetSuccessNotice });
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      setNotice({ error: true, message: code === 'NIDHI_AUTHENTICATOR_SETUP_FAILED' ? copy.readError : code || copy.readError });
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
          readOnly={Boolean(setup)}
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
          readOnly={Boolean(setup)}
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
      {setup && (
        <div className="form-group">
          <Image src={setup.qrCodeUrl} width={180} height={180} unoptimized alt={settings.scanQr} />
          <p>{settings.secretKey} <code data-testid="nidhi-invite-authenticator-key">{setup.secret}</code></p>
          <label className="form-label" htmlFor="nidhi-rp-authenticator">{settings.enterSixDigit}</label>
          <input
            id="nidhi-rp-authenticator"
            name="authenticatorCode"
            className="form-control"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            pattern="[0-9]{6}"
            required
          />
          <button type="button" className="btn btn-secondary" disabled={pending} onClick={() => setSetup(undefined)}>
            {settings.cancel}
          </button>
        </div>
      )}
      <button type="submit" className="btn btn-primary nidhi-submit" disabled={pending || !ready}>
        {setup ? settings.verifyAndEnable : copy.resetPasswordBtn}
      </button>
    </form>
  );
}
