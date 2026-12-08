'use client';

import { useState, type FormEvent } from 'react';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_GOVERNANCE_API_PATH } from '@/lib/nidhi/edition';

export type CustomerDecisionRuleConfig = {
  kind: string;
  label: string;
  rules: readonly string[];
  existingObligationRequired?: boolean;
};

export type RecordedPolicyDecisionResult = {
  id: string;
  decisionRef: string;
  command: string;
  subjectRef: string;
  evaluationStatus: string;
  reason: string | null;
};

export default function CustomerPolicyDecisionPanel({
  copy,
  activeBranchId,
  reviewerRole,
  title,
  targetKind,
  rules,
  existingObligationRequired = false,
  buildTarget,
  onRecorded,
}: {
  copy: typeof en.nidhi;
  activeBranchId: string;
  reviewerRole: 'maker' | 'checker' | null;
  title: string;
  targetKind: string;
  rules: readonly string[];
  existingObligationRequired?: boolean;
  buildTarget: () => Record<string, unknown> | null;
  onRecorded?: (decision: RecordedPolicyDecisionResult) => void;
}) {
  const [evidenceRef, setEvidenceRef] = useState('verified-evidence-01');
  const [existingObligation, setExistingObligation] = useState(existingObligationRequired);
  const [outcomes, setOutcomes] = useState<Record<string, 'PASS' | 'FAIL' | 'UNRESOLVED'>>(() =>
    Object.fromEntries(rules.map((r) => [r, 'PASS' as const])),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RecordedPolicyDecisionResult | null>(null);

  if (reviewerRole !== 'maker') {
    return null;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const target = buildTarget();
    if (!target) {
      setError(copy.customerPolicyTargetRequired);
      return;
    }
    const normalizedOutcomes = Object.fromEntries(
      rules.map((rule) => [rule, outcomes[rule] ?? 'UNRESOLVED']),
    );
    setBusy(true);
    try {
      const res = await fetch(NIDHI_CUSTOMER_GOVERNANCE_API_PATH, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-branch-id': activeBranchId,
        },
        body: JSON.stringify({
          command: 'recordPolicyDecision',
          evidenceRef,
          existingObligation: existingObligationRequired ? existingObligation : false,
          ruleOutcomes: normalizedOutcomes,
          target: { kind: targetKind, ...target },
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || copy.approvalError);
      const saved = json.data as RecordedPolicyDecisionResult;
      setResult(saved);
      onRecorded?.(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : copy.approvalError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="workspace-panel workspace-form-grid" onSubmit={(e) => void handleSubmit(e)}>
      <div className="workspace-field workspace-field--full">
        <h3>{title}</h3>
      </div>
      <label className="workspace-field">
        <span>{copy.customerEvidenceRefLabel}</span>
        <input
          name="evidenceRef"
          className="form-control"
          value={evidenceRef}
          onChange={(e) => setEvidenceRef(e.target.value)}
          required
        />
      </label>
      {existingObligationRequired && (
        <label className="workspace-field">
          <span>{copy.customerObligationVerifiedLabel}</span>
          <select
            name="existingObligation"
            className="form-control"
            value={existingObligation ? 'YES' : 'NO'}
            onChange={(e) => setExistingObligation(e.target.value === 'YES')}
          >
            <option value="YES">{copy.customerStatusActive}</option>
            <option value="NO">{copy.customerNone}</option>
          </select>
        </label>
      )}
      {rules.map((rule) => (
        <label key={rule} className="workspace-field">
          <span>{copy.customerRuleOutcomeLabel} {rule}</span>
          <select
            name={`rule-${rule}`}
            className="form-control"
            value={outcomes[rule] ?? 'PASS'}
            onChange={(e) =>
              setOutcomes((prev) => ({
                ...prev,
                [rule]: e.target.value as 'PASS' | 'FAIL' | 'UNRESOLVED',
              }))
            }
          >
            <option value="PASS">PASS</option>
            <option value="FAIL">FAIL</option>
            <option value="UNRESOLVED">UNRESOLVED</option>
          </select>
        </label>
      ))}
      <div className="workspace-form-actions">
        <button type="submit" className="btn btn-secondary" disabled={busy}>
          {copy.customerRecordDecisionBtn}
        </button>
      </div>
      {error && (
        <p className="workspace-alert workspace-alert--error workspace-field--full" role="alert">
          {error}
        </p>
      )}
      {result && (
        <p className="workspace-alert workspace-alert--ok workspace-field--full" role="status">
          {copy.customerDecisionRecorded}: <code>{result.id}</code> ({result.evaluationStatus})
        </p>
      )}
    </form>
  );
}

