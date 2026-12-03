'use client';

import { useState, type FormEvent } from 'react';
import { signIn } from 'next-auth/react';
import { NIDHI_WORKSPACE_PATH } from '@/lib/nidhi/edition';

export default function LoginForm({ copy }: {
  copy: { username: string; password: string; code: string; signIn: string; loginError: string };
}) {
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
        redirectTo: NIDHI_WORKSPACE_PATH,
      });
      if (result?.ok && !result.error) {
        window.location.assign(NIDHI_WORKSPACE_PATH);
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
    <form onSubmit={submit} aria-busy={pending}>
      {failed && <p role="alert" className="nidhi-error">{copy.loginError}</p>}
      <div className="form-group">
        <label className="form-label" htmlFor="nidhi-username">{copy.username}</label>
        <input id="nidhi-username" name="username" className="form-control" autoComplete="username" required />
      </div>
      <div className="form-group">
        <label className="form-label" htmlFor="nidhi-password">{copy.password}</label>
        <input id="nidhi-password" name="password" className="form-control" type="password" autoComplete="current-password" required />
      </div>
      <div className="form-group">
        <label className="form-label" htmlFor="nidhi-code">{copy.code}</label>
        <input id="nidhi-code" name="totpCode" className="form-control" inputMode="numeric" autoComplete="one-time-code" />
      </div>
      <button type="submit" className="btn btn-primary nidhi-submit" disabled={pending}>{copy.signIn}</button>
    </form>
  );
}
