'use client';

import { useState, type FormEvent } from 'react';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_COMPLIANCE_PATH, NIDHI_CUSTOMER_GOVERNANCE_API_PATH } from '@/lib/nidhi/edition';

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
  policyVersion: string;
};

type PanelProps = {
  copy: typeof en.nidhi;
  activeBranchId: string;
  reviewerRole: 'maker' | 'checker' | null;
  title: string;
  targetKind: string;
  rules: readonly string[];
  existingObligationRequired?: boolean;
  buildTarget: () => Record<string, unknown> | null;
  onRecorded?: (decision: RecordedPolicyDecisionResult) => void;
};

export default function CustomerPolicyDecisionPanel({ buildTarget, ...props }: PanelProps) {
  if (props.reviewerRole !== 'maker') return null;
  const fields = buildTarget();
  const target = fields && { kind: props.targetKind, ...fields };
  return <PolicyEvidenceForm
    key={JSON.stringify([props.activeBranchId, props.targetKind, props.rules, target])}
    {...props}
    target={target}
  />;
}

function PolicyEvidenceForm({
  copy, activeBranchId, title, rules, target, existingObligationRequired, onRecorded,
}: Omit<PanelProps, 'buildTarget'> & { target: Record<string, unknown> | null }) {
  const [evidenceId, setEvidenceId] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RecordedPolicyDecisionResult | null>(null);
  const ruleLabels: Record<string, string> = copy.customerPolicyRuleNames;
  const outcomeLabels: Record<string, string> = {
    ALLOW: copy.customerEvidenceVerified,
    DENY: copy.customerRuleFail,
    REVIEW_REQUIRED: copy.customerRuleUnresolved,
  };

  async function submit(event: FormEvent<HTMLFormElement>, record: boolean) {
    event.preventDefault();
    setError(null);
    if (!target) {
      setError(copy.customerPolicyTargetRequired);
      return;
    }
    const formData = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const response = await fetch(NIDHI_CUSTOMER_GOVERNANCE_API_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-branch-id': activeBranchId },
        body: JSON.stringify(record ? {
          command: 'recordPolicyDecision', evidenceId, target,
        } : {
          command: 'submitPolicyEvidence', target,
          evidenceRef: formData.get('evidenceRef'),
          evidenceHash: formData.get('evidenceHash'),
          reason: formData.get('reason'),
          ruleOutcomes: Object.fromEntries(rules.map((rule) => [rule, formData.get(`rule-${rule}`)])),
        }),
      });
      const json = await response.json();
      if (!response.ok) {
        if (json.error === 'NIDHI_CUSTOMER_EVIDENCE_REQUIRED') throw new Error(copy.customerEvidenceNeedsReview);
        if (json.error === 'NIDHI_CUSTOMER_EVIDENCE_STALE') throw new Error(copy.customerEvidenceStale);
        throw new Error(copy.approvalError);
      }
      if (record) {
        const saved = json.data as RecordedPolicyDecisionResult;
        setResult(saved);
        onRecorded?.(saved);
      } else {
        setEvidenceId(json.data.id);
        setSubmitted(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : copy.approvalError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="workspace-stack">
      <form className="workspace-panel workspace-form-grid" onSubmit={(event) => void submit(event, false)}>
        <div className="workspace-field workspace-field--full"><h3>{title}</h3></div>
        <label className="workspace-field">
          <span>{copy.customerEvidenceDocumentRef}</span>
          <input name="evidenceRef" className="form-control" required />
        </label>
        <label className="workspace-field">
          <span>{copy.fileChecksum}</span>
          <input name="evidenceHash" className="form-control" pattern="[a-fA-F0-9]{64}" required />
        </label>
        <label className="workspace-field workspace-field--full">
          <span>{copy.remarksLabel}</span>
          <input name="reason" className="form-control" minLength={8} maxLength={500} required />
        </label>
        {existingObligationRequired && <p className="workspace-muted workspace-field--full">{copy.customerObligationFromRecords}</p>}
        {rules.map((rule) => (
          <label key={rule} className="workspace-field">
            <span>{ruleLabels[rule]}</span>
            <select name={`rule-${rule}`} className="form-control" defaultValue="UNRESOLVED">
              <option value="UNRESOLVED">{copy.customerRuleUnresolved}</option>
              <option value="PASS">{copy.customerRulePass}</option>
              <option value="FAIL">{copy.customerRuleFail}</option>
            </select>
          </label>
        ))}
        <div className="workspace-form-actions">
          <button type="submit" className="btn btn-secondary" disabled={busy || !target}>{copy.customerEvidenceSubmit}</button>
        </div>
      </form>
      <form className="workspace-panel workspace-form-grid" onSubmit={(event) => void submit(event, true)}>
        <label className="workspace-field">
          <span>{copy.customerEvidenceRequest}</span>
          <input name="evidenceId" className="form-control" value={evidenceId} onChange={(event) => {
            setEvidenceId(event.target.value);
            setResult(null);
          }} required />
        </label>
        <div className="workspace-form-actions">
          <button type="submit" className="btn btn-secondary" disabled={busy || !target}>{copy.customerRecordDecisionBtn}</button>
          <a href={`${NIDHI_CUSTOMER_COMPLIANCE_PATH}?branch=${encodeURIComponent(activeBranchId)}#customer-policy-evidence`} className="btn btn-secondary">
            {copy.customerEvidenceQueue}
          </a>
        </div>
        {submitted && !result && <p className="workspace-muted workspace-field--full" role="status">{copy.customerEvidenceNeedsReview}</p>}
        {error && <p className="workspace-alert workspace-alert--error workspace-field--full" role="alert">{error}</p>}
        {result && (
          <p className="workspace-alert workspace-alert--ok workspace-field--full" role="status">
            {copy.customerDecisionRecorded} · {result.policyVersion} · {outcomeLabels[result.evaluationStatus] ?? copy.customerRuleUnresolved}
          </p>
        )}
      </form>
    </div>
  );
}
