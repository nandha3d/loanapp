'use client';

import { useState, useSyncExternalStore, type FormEvent } from 'react';
import Link from 'next/link';
import { signIn } from 'next-auth/react';
import PasswordInput from '@/components/ui/PasswordInput';
import {
  NIDHI_FORGOT_PASSWORD_PATH,
  NIDHI_RESET_PASSWORD_PATH,
} from '@/lib/nidhi/edition';

const subscribeToHydration = () => () => {};

export default function LoginForm({ copy, workspacePath, requireAuthenticator = false }: {
  workspacePath: string;
  requireAuthenticator?: boolean;
  copy: {
    username: string;
    password: string;
    code: string;
    signIn: string;
    loginError: string;
    forgotPasswordLink: string;
    resetPasswordLink: string;
  };
}) {
  const ready = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setFailed(false);
    const data = new FormData(event.currentTarget);
    try {
      const result = await signIn('credentials', {
        username: data.get('username'),
        password: data.get('password'),
        totpCode: data.get('totpCode'),
        redirect: false,
        redirectTo: workspacePath,
      });
      if (result?.ok && !result.error) {
        window.location.assign(workspacePath);
        return;
      }
      setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <form method="post" onSubmit={submit} aria-busy={pending} data-hydrated={ready ? '1' : '0'}>
      {failed && <p role="alert" className="nidhi-error">{copy.loginError}</p>}
      <div className="form-group">
        <label className="form-label" htmlFor="nidhi-username">{copy.username}</label>
        <input id="nidhi-username" name="username" className="form-control" autoComplete="username" required />
      </div>
      <div className="form-group">
        <label className="form-label" htmlFor="nidhi-password">{copy.password}</label>
        <PasswordInput id="nidhi-password" name="password" className="form-control" autoComplete="current-password" required />
      </div>
      <div className="form-group">
        <label className="form-label" htmlFor="nidhi-code">{copy.code}</label>
        <input id="nidhi-code" name="totpCode" className="form-control" inputMode="numeric" autoComplete="one-time-code" required={requireAuthenticator} />
      </div>
      <button type="submit" className="btn btn-primary nidhi-submit" disabled={pending || !ready}>{copy.signIn}</button>
      {!requireAuthenticator && <div className="nidhi-auth-links">
        <Link href={NIDHI_FORGOT_PASSWORD_PATH}>{copy.forgotPasswordLink}</Link>
        <Link href={NIDHI_RESET_PASSWORD_PATH}>{copy.resetPasswordLink}</Link>
      </div>}
    </form>
  );
}
