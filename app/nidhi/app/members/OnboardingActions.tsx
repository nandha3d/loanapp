'use client';

import { useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { membersHref, onboardingApi, onboardingError, type Labels } from './onboardingUi';

export function useOnboardingAction(copy: Labels, branch: string) {
  const busyRef = useRef(false);
  const last = useRef<{ payload: string; key: string } | null>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function send(input: Record<string, unknown>, file?: File) {
    if (busyRef.current) return null;
    busyRef.current = true;
    setBusy(true);
    setError('');
    const payload = JSON.stringify({ input, file: file && [file.name, file.type, file.lastModified, file.size] });
    if (last.current?.payload !== payload) last.current = { payload, key: window.crypto.randomUUID() };
    const metadata = JSON.stringify({ ...input, key: last.current.key });
    try {
      const headers: Record<string, string> = { 'x-branch-id': branch };
      let body: string | FormData = metadata;
      if (file) {
        body = new FormData();
        body.set('metadata', metadata);
        body.set('proof', file);
      } else headers['Content-Type'] = 'application/json';
      const response = await fetch(onboardingApi, { method: 'POST', headers, body, cache: 'no-store' });
      const result = await response.json();
      if (!response.ok || !result.data) {
        setError(onboardingError(copy, result.error));
        requestAnimationFrame(() => errorRef.current?.focus());
        return null;
      }
      last.current = null;
      return result.data as { caseId?: string; memberId?: string; stage?: string };
    } catch {
      setError(copy.readError);
      requestAnimationFrame(() => errorRef.current?.focus());
      return null;
    } finally {
      setBusy(false);
      busyRef.current = false;
    }
  }
  return { busy, error, errorRef, send };
}

export function StartOnboardingButton({ scope, branch, copy, customerId, memberId, kind = 'ADMISSION', children }: {
  scope: string; branch: string; copy: Labels; customerId?: string; memberId?: string;
  kind?: 'ADMISSION' | 'KYC_RENEWAL' | 'CHANGE'; children: ReactNode;
}) {
  const router = useRouter();
  const action = useOnboardingAction(copy, branch);
  return <div>
    <button type="button" className="btn btn-primary" disabled={action.busy} onClick={async () => {
      const result = await action.send({ command: 'start', kind, customerId, memberId });
      if (result?.caseId) router.push(membersHref(scope, { view: 'case', caseId: result.caseId }));
      else if (result?.memberId) router.push(membersHref(scope, { view: 'profile', memberId: result.memberId }));
    }}>{action.busy ? copy.memberOnboarding.busy : children}</button>
    {action.error && <p role="alert" ref={action.errorRef} tabIndex={-1} className="workspace-alert workspace-alert--error">{action.error}</p>}
  </div>;
}
