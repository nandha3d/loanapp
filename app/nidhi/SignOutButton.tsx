'use client';

import { useState } from 'react';
import { signOut } from 'next-auth/react';
import { NIDHI_LOGIN_PATH } from '@/lib/nidhi/edition';

export default function SignOutButton({ label, error }: { label: string; error: string }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function handleSignOut() {
    setBusy(true);
    setFailed(false);
    try {
      await signOut({ redirectTo: NIDHI_LOGIN_PATH });
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button type="button" className="btn btn-secondary" disabled={busy} onClick={handleSignOut}>{label}</button>
      {failed && <p className="nidhi-error" role="alert">{error}</p>}
    </div>
  );
}
