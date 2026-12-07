'use client';

import { useState, useSyncExternalStore, type FormEvent } from 'react';
import Image from 'next/image';
import { signOut } from 'next-auth/react';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_PROFILE_API_PATH, NIDHI_LOGIN_PATH } from '@/lib/nidhi/edition';

const subscribeToHydration = () => () => {};

type Setup = { secret: string; qrCodeUrl: string; setupToken: string };

export default function CustomerAuthenticator({
  copy, settings, branchId, enabled,
}: {
  copy: typeof en.nidhi;
  settings: typeof en.settings;
  branchId: string;
  enabled: boolean;
}) {
  const ready = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const [setup, setSetup] = useState<Setup>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function post<T>(data: Record<string, string>): Promise<T> {
    const response = await fetch(NIDHI_CUSTOMER_PROFILE_API_PATH, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-branch-id': branchId },
      body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error(copy.readError);
    return (await response.json()).data as T;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    setBusy(true);
    setError('');
    try {
      if (setup) {
        await post({ command: 'enableAuthenticator', setupToken: setup.setupToken, code: String(values.get('code') ?? '') });
        setSetup(undefined);
        await signOut({ redirectTo: NIDHI_LOGIN_PATH });
      } else {
        const currentPassword = String(values.get('currentPassword') ?? '');
        setSetup(await post<Setup>({ command: 'startAuthenticatorSetup', currentPassword }));
      }
    } catch {
      setError(copy.readError);
    } finally {
      form.reset();
      setBusy(false);
    }
  }

  return (
    <section className="card workspace-panel" aria-labelledby="customer-authenticator-title">
      <div className="card-header">
        <h2 id="customer-authenticator-title">{settings.twoFa}</h2>
      </div>
      <p className="workspace-muted">{enabled ? settings.statusEnabled : settings.twoFaIntro}</p>
      {error && <p className="workspace-alert workspace-alert--error" role="alert">{error}</p>}
      {!enabled && (
        <form key={setup ? 'confirm' : 'start'} method="post" className="workspace-form-grid" onSubmit={submit}>
          {setup ? (
            <>
              <div className="workspace-field workspace-field--full">
                <Image src={setup.qrCodeUrl} width={180} height={180} unoptimized alt={settings.scanQr} />
                <p>{settings.secretKey} <code data-testid="nidhi-authenticator-key">{setup.secret}</code></p>
              </div>
              <label className="workspace-field">
                <span>{settings.enterSixDigit}</span>
                <input name="code" className="form-control" type="text" inputMode="numeric"
                  autoComplete="one-time-code" required maxLength={6} pattern="[0-9]{6}" />
              </label>
            </>
          ) : (
            <label className="workspace-field">
              <span>{copy.customerCurrentPasswordLabel}</span>
              <input name="currentPassword" className="form-control" type="password" autoComplete="current-password"
                required maxLength={128} />
            </label>
          )}
          <div className="workspace-form-actions">
            <button className="btn btn-primary" type="submit" disabled={busy || !ready}>
              {setup ? settings.verifyAndEnable : settings.enableTwoFa}
            </button>
            {setup && (
              <button className="btn btn-secondary" type="button" disabled={busy} onClick={() => {
                setSetup(undefined);
                setError('');
              }}>{settings.cancel}</button>
            )}
          </div>
        </form>
      )}
    </section>
  );
}
