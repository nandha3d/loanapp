'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { InlineNotice } from '@/components/nidhi/ui';
import type { en } from '@/i18n/en';
import { NIDHI_MEMBER_PORTAL_API_PATH, NIDHI_MEMBER_PORTAL_PATH } from '@/lib/nidhi/edition';

export default function MemberLoginForm({ copy }: { copy: typeof en.nidhi }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const fd = new FormData(e.currentTarget);
    try {
      const res = await fetch(NIDHI_MEMBER_PORTAL_API_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          command: 'login',
          memberNumber: String(fd.get('memberNumber') ?? '').trim(),
          accessCode: String(fd.get('accessCode') ?? '').trim(),
        }),
      });
      if (!res.ok) {
        throw new Error(res.status === 429 ? copy.memberLoginRateLimited
          : res.status === 401 ? copy.memberLoginFailed : copy.readError);
      }
      router.push(NIDHI_MEMBER_PORTAL_PATH);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : copy.readError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="workspace-form-grid" onSubmit={handleSubmit}>
      {error && <InlineNotice tone="danger" message={error} />}
      <label className="workspace-field workspace-field--full">
        <span>{copy.memberNumberLabel}</span>
        <input name="memberNumber" className="form-control" autoComplete="username" required />
      </label>
      <label className="workspace-field workspace-field--full">
        <span>{copy.memberAccessCodeLabel}</span>
        <input type="password" name="accessCode" className="form-control" autoComplete="current-password" required />
      </label>
      <button type="submit" className="btn btn-primary" disabled={busy}>
        {copy.memberLoginAction}
      </button>
    </form>
  );
}
