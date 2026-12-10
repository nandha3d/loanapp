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
          phone: String(fd.get('phone') ?? '').trim(),
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || copy.readError);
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
        <input name="memberNumber" className="form-control" required placeholder="MEM-001" />
      </label>
      <label className="workspace-field workspace-field--full">
        <span>{copy.memberPhoneLabel}</span>
        <input name="phone" className="form-control" required placeholder="9876543210" />
      </label>
      <button type="submit" className="btn btn-primary" disabled={busy}>
        {copy.memberLoginAction}
      </button>
    </form>
  );
}
