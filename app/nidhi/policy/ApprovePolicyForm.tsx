'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { NIDHI_POLICY_APPROVAL_PATH } from '@/lib/nidhi/edition';

export default function ApprovePolicyForm({ versionId, canonicalDigest, copy }: {
  versionId: string;
  canonicalDigest: string;
  copy: { approvePolicy: string; approvalHash: string; approvalError: string };
}) {
  const router = useRouter();
  const [state, setState] = useState<'idle' | 'pending' | 'approved' | 'error'>('idle');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const evidenceHash = new FormData(event.currentTarget).get('evidenceHash');
    setState('pending');
    const response = await fetch(NIDHI_POLICY_APPROVAL_PATH, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ versionId, evidenceHash, expectedCanonicalDigest: canonicalDigest }),
    }).catch(() => null);
    if (!response?.ok) {
      setState('error');
      return;
    }
    setState('approved');
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="nidhi-policy-form">
      <label>
        {copy.approvalHash}
        <input type="text" name="evidenceHash" pattern="[a-fA-F0-9]{64}" maxLength={64}
          className="form-control" autoComplete="off" spellCheck={false} required />
      </label>
      {state === 'error' && <p className="nidhi-error" role="alert">{copy.approvalError}</p>}
      <button type="submit" className="btn btn-primary" disabled={state === 'pending' || state === 'approved'}>
        {copy.approvePolicy}
      </button>
    </form>
  );
}
