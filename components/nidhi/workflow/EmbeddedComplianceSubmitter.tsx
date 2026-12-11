'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { InlineNotice, StatusBadge } from '@/components/nidhi/ui';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_APPROVALS_PATH, NIDHI_CUSTOMER_WORKFLOWS_API_PATH } from '@/lib/nidhi/edition';
import type { NidhiEvidenceCategory } from '@/lib/nidhi/evidenceStorage';
import type { WorkflowComplianceCheck } from '@/lib/nidhi/workflowCompliance';
import ComplianceCheckPanel from './ComplianceCheckPanel';
import EvidenceUploader, { type UploadedWorkflowArtifact } from './EvidenceUploader';

export type RecordedPolicyDecisionResult = {
  id: string;
  decisionRef: string;
  command: string;
  subjectRef: string;
  evaluationStatus: string;
  reason: string | null;
  policyVersion: string;
};

type PreviewResponse = {
  intent: { command: string; subjectRef: string; decisionRef: string };
  compliance: {
    policyVersionCode: string | null;
    checks: WorkflowComplianceCheck[];
    summary: { hardBlocked: boolean; overallReady: boolean };
  };
  activeRequest: {
    id: string;
    stage: string;
    revision: number;
    policyEvidenceId: string | null;
    policyReviewId: string | null;
    policyDecisionId: string | null;
    returnReason: string | null;
    reviewNotes: string | null;
    makerId: string;
    checkerId: string | null;
    expiresAt: string | null;
  } | null;
};

function inferCategory(targetKind: string): NidhiEvidenceCategory {
  if (['admitMember', 'verifyNominees', 'exitMembership'].includes(targetKind)) return 'KYC';
  if (['sanctionLoan', 'fundLoanApproval', 'fundLoanLedger', 'settleLoan'].includes(targetKind)) return 'COLLATERAL';
  return 'DOCUMENT';
}

export default function EmbeddedComplianceSubmitter({
  copy,
  activeBranchId,
  reviewerRole,
  title,
  targetKind,
  target,
  onRecorded,
}: {
  copy: typeof en.nidhi;
  activeBranchId: string;
  reviewerRole: 'maker' | 'checker' | null;
  title: string;
  targetKind: string;
  target: Record<string, unknown> | null;
  onRecorded?: (decision: RecordedPolicyDecisionResult) => void;
}) {
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [artifacts, setArtifacts] = useState<UploadedWorkflowArtifact[]>([]);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger' | 'info'; message: string } | null>(null);

  const targetKey = useMemo(() => JSON.stringify([activeBranchId, targetKind, target]), [activeBranchId, targetKind, target]);
  const artifactIds = useMemo(() => artifacts.map((a) => a.evidenceId), [artifacts]);

  useEffect(() => {
    if (!target || reviewerRole !== 'maker') {
      setPreview(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(NIDHI_CUSTOMER_WORKFLOWS_API_PATH, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-branch-id': activeBranchId },
          body: JSON.stringify({
            command: 'previewWorkflow',
            target,
            evidenceArtifactIds: artifactIds,
          }),
        });
        const json = await res.json();
        if (!cancelled && res.ok && json.data) {
          const data = json.data as PreviewResponse;
          setPreview(data);
          if (data.activeRequest?.policyDecisionId) {
            onRecorded?.({
              id: data.activeRequest.policyDecisionId,
              decisionRef: data.intent.decisionRef,
              command: data.intent.command,
              subjectRef: data.intent.subjectRef,
              evaluationStatus: 'ALLOW',
              reason: null,
              policyVersion: data.compliance.policyVersionCode ?? '',
            });
          }
        }
      } catch {
        // Keep preview silent on transient network errors
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [targetKey, artifactIds.join(','), reviewerRole]);

  if (reviewerRole !== 'maker') return null;

  const activeRequest = preview?.activeRequest ?? null;
  const stage = activeRequest?.stage ?? 'DRAFT';

  async function handleSubmitForReview() {
    if (!target) {
      setNotice({ tone: 'danger', message: copy.customerPolicyTargetRequired });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const subjectLabel = `${title} · ${preview?.intent.subjectRef ?? targetKind}`;
      const res = await fetch(NIDHI_CUSTOMER_WORKFLOWS_API_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-branch-id': activeBranchId },
        body: JSON.stringify({
          command: 'submitWorkflow',
          target,
          subjectLabel,
          reason: reason.trim() || subjectLabel,
          evidenceArtifactIds: artifactIds,
          requestId: activeRequest?.stage === 'RETURNED' ? activeRequest.id : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || copy.approvalError);
      }
      setNotice({ tone: 'success', message: copy.wp28AwaitingCheckerMsg });
      // Refresh preview
      const refresh = await fetch(NIDHI_CUSTOMER_WORKFLOWS_API_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-branch-id': activeBranchId },
        body: JSON.stringify({ command: 'previewWorkflow', target, evidenceArtifactIds: artifactIds }),
      });
      const refreshJson = await refresh.json();
      if (refresh.ok && refreshJson.data) setPreview(refreshJson.data);
    } catch (err) {
      setNotice({ tone: 'danger', message: err instanceof Error ? err.message : copy.approvalError });
    } finally {
      setBusy(false);
    }
  }

  async function handleFinalize() {
    if (!activeRequest) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(NIDHI_CUSTOMER_WORKFLOWS_API_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-branch-id': activeBranchId },
        body: JSON.stringify({
          command: 'finalizeWorkflowDecision',
          requestId: activeRequest.id,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || copy.approvalError);
      }
      const decisionId = json.data.decisionId as string;
      onRecorded?.({
        id: decisionId,
        decisionRef: preview?.intent.decisionRef ?? '',
        command: preview?.intent.command ?? targetKind,
        subjectRef: preview?.intent.subjectRef ?? '',
        evaluationStatus: json.data.evaluationStatus ?? 'ALLOW',
        reason: null,
        policyVersion: preview?.compliance.policyVersionCode ?? '',
      });
      setNotice({ tone: 'success', message: copy.wp28AuthorizedMsg });
    } catch (err) {
      setNotice({ tone: 'danger', message: err instanceof Error ? err.message : copy.approvalError });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="workspace-stack" style={{ gap: '0.75rem' }}>
      <div className="workspace-panel" style={{ display: 'grid', gap: '0.75rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
          <h3 style={{ margin: 0 }}>{title}</h3>
          <StatusBadge
            status={
              stage === 'AUTHORIZED' || stage === 'EXECUTED'
                ? 'APPROVED'
                : stage === 'REJECTED'
                  ? 'REJECTED'
                  : 'PENDING'
            }
            label={stage}
          />
        </div>

        {preview && (
          <ComplianceCheckPanel
            copy={copy}
            checks={preview.compliance.checks}
            activeBranchId={activeBranchId}
            policyVersionCode={preview.compliance.policyVersionCode}
          />
        )}

        {(stage === 'DRAFT' || stage === 'RETURNED') && (
          <>
            {activeRequest?.returnReason && (
              <InlineNotice tone="danger" message={`${copy.wp28ReturnedMsg} (${activeRequest.returnReason})`} />
            )}
            <EvidenceUploader
              copy={copy}
              activeBranchId={activeBranchId}
              category={inferCategory(targetKind)}
              subjectRef={preview?.intent.subjectRef ?? targetKind}
              requestId={activeRequest?.id}
              disabled={busy || !target}
              artifacts={artifacts}
              onUploaded={(artifact) => setArtifacts((prev) => [...prev, artifact])}
            />
            <label className="workspace-field">
              <span>{copy.remarksLabel}</span>
              <input
                type="text"
                className="form-control"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={title}
                maxLength={500}
              />
            </label>
            <div className="workspace-form-actions">
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy || !target || Boolean(preview?.compliance.summary.hardBlocked)}
                onClick={() => void handleSubmitForReview()}
              >
                {copy.wp28SubmitForReviewBtn}
              </button>
            </div>
          </>
        )}

        {(stage === 'SUBMITTED' || stage === 'IN_REVIEW') && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <InlineNotice tone="info" message={copy.wp28AwaitingCheckerMsg} />
            <Link
              href={`${NIDHI_CUSTOMER_APPROVALS_PATH}?branch=${encodeURIComponent(activeBranchId)}`}
              className="btn btn-secondary btn-sm"
            >
              {copy.customerEvidenceQueue}
            </Link>
          </div>
        )}

        {stage === 'READY_TO_FINALIZE' && (
          <div style={{ display: 'grid', gap: '0.5rem' }}>
            <InlineNotice tone="success" message={copy.wp28ReadyToFinalizeMsg} />
            <div className="workspace-form-actions">
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() => void handleFinalize()}
              >
                {copy.wp28FinalizeUnlockBtn}
              </button>
            </div>
          </div>
        )}

        {(stage === 'AUTHORIZED' || stage === 'EXECUTED') && (
          <InlineNotice tone="success" message={copy.wp28AuthorizedMsg} />
        )}

        {notice && <InlineNotice tone={notice.tone} message={notice.message} />}
      </div>
    </div>
  );
}
