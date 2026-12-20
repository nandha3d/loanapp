'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { membersHref, onboardingApi, onboardingError, type Labels } from './onboardingUi';

export function useOnboardingAction(copy: Labels, branch: string) {
  const busyRef = useRef(false);
  const last = useRef<{ payload: string; key: string } | null>(null);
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
        return null;
      }
      last.current = null;
      return result.data as { caseId?: string; memberId?: string; stage?: string };
    } catch {
      setError(copy.readError);
      return null;
    } finally {
      setBusy(false);
      busyRef.current = false;
    }
  }
  return { busy, error, send };
}

export function OnboardingError({ message, children }: { message: string; children?: ReactNode }) {
  const notice = useRef<HTMLDivElement>(null);
  useEffect(() => { if (message) notice.current?.focus(); }, [message]);
  if (!message) return null;
  return <div role="alert" ref={notice} tabIndex={-1} className="workspace-alert workspace-alert--error">
    <p>{message}</p>{children}
  </div>;
}

export function StartOnboardingButton({ scope, branch, copy, customerId, memberId, kind = 'ADMISSION', className = 'btn btn-primary', icon, children }: {
  scope: string; branch: string; copy: Labels; customerId?: string; memberId?: string;
  kind?: 'ADMISSION' | 'KYC_RENEWAL' | 'CHANGE'; className?: string; icon?: string; children: ReactNode;
}) {
  const router = useRouter();
  const action = useOnboardingAction(copy, branch);
  return <div className="nidhi-inline-action">
    <button type="button" className={className} disabled={action.busy} onClick={async () => {
      const result = await action.send({ command: 'start', kind, customerId, memberId });
      if (result?.caseId) router.push(membersHref(scope, { view: 'case', caseId: result.caseId }));
      else if (result?.memberId) router.push(membersHref(scope, { view: 'profile', memberId: result.memberId }));
    }}>
      {icon && <span className="material-icons-outlined nidhi-action__icon" aria-hidden="true">{icon}</span>}
      <span className="nidhi-action__label">{action.busy ? copy.memberOnboarding.busy : children}</span>
    </button>
    <OnboardingError message={action.error} />
  </div>;
}
