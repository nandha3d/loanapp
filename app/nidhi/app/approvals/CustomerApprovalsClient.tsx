'use client';

import { useMemo, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Drawer,
  FilterBar,
  InlineNotice,
  MetricStrip,
  PageHeader,
  SectionTabs,
  StatusBadge,
  type MetricItem,
} from '@/components/nidhi/ui';
import ComplianceCheckPanel from '@/components/nidhi/workflow/ComplianceCheckPanel';
import WorkflowTimeline, { type WorkflowTimelineItem } from '@/components/nidhi/workflow/WorkflowTimeline';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_GOVERNANCE_API_PATH, NIDHI_CUSTOMER_WORKFLOWS_API_PATH } from '@/lib/nidhi/edition';
import type { WorkflowComplianceCheck } from '@/lib/nidhi/workflowCompliance';

const subscribeToHydration = () => () => {};

type ApprovalsData = {
  queues: {
    pendingApprovals: number;
    heldLedgerDays: number;
    reviewSettlements: number;
    unknownPayoutAttempts: number;
    tellerExceptions: number;
  };
  requests: {
    id: string;
    requestType: string;
    entityType?: string;
    subject: string;
    payloadHash?: string;
    status: string;
    reason: string | null;
    reviewNotes: string | null;
    canReview: boolean;
    requestedBy: string;
    assignedTo: string | null;
    reviewedBy: string | null;
    createdAt: string;
    reviewedAt: string | null;
  }[];
};

type UnifiedInboxItem = {
  source: 'WORKFLOW' | 'APPROVAL_REQUEST';
  id: string;
  operationKind: string;
  businessRef: string;
  subjectLabel: string;
  memberName: string | null;
  amount: string | null;
  currency: string;
  stage: string;
  executionStatus: string;
  revision: number;
  makerId: string;
  makerName: string;
  checkerId: string | null;
  checkerName: string | null;
  assignedToName: string | null;
  canReview: boolean;
  canFinalize: boolean;
  returnReason: string | null;
  reviewNotes: string | null;
  remediationPath: string;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
};

type UnifiedInboxData = {
  total: number;
  items: UnifiedInboxItem[];
  counts: {
    all: number;
    awaitingReview: number;
    returned: number;
    authorized: number;
    completed: number;
    exceptions: number;
  };
};

type WorkflowDetail = {
  id: string;
  operationKind: string;
  businessRef: string;
  subjectLabel: string;
  memberName: string | null;
  amount: string | null;
  stage: string;
  executionStatus: string;
  revision: number;
  checksJson: WorkflowComplianceCheck[];
  returnReason: string | null;
  reviewNotes: string | null;
  remediationPath: string | null;
  revisions: WorkflowTimelineItem[];
};

type InboxTab = 'ALL' | 'MY_TASKS' | 'AWAITING_REVIEW' | 'RETURNED' | 'AUTHORIZED' | 'COMPLETED' | 'EXCEPTIONS';

export default function CustomerApprovalsClient({
  copy,
  language,
  activeBranchId,
  reviewerRole,
  data,
  unifiedInbox,
}: {
  copy: typeof en.nidhi;
  language: string;
  activeBranchId: string;
  reviewerRole: 'maker' | 'checker' | null;
  data: ApprovalsData;
  unifiedInbox?: UnifiedInboxData;
}) {
  const router = useRouter();
  const ready = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const [activeTab, setActiveTab] = useState<InboxTab>('ALL');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();
  const [selectedDetail, setSelectedDetail] = useState<WorkflowDetail | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');
  const numbers = new Intl.NumberFormat(language);

  const inboxItems = unifiedInbox?.items ?? [];

  const filteredWorkflows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return inboxItems.filter((r) => {
      if (activeTab === 'AWAITING_REVIEW' && !['SUBMITTED', 'IN_REVIEW', 'PENDING'].includes(r.stage)) return false;
      if (activeTab === 'RETURNED' && r.stage !== 'RETURNED') return false;
      if (activeTab === 'AUTHORIZED' && !['READY_TO_FINALIZE', 'AUTHORIZED'].includes(r.stage)) return false;
      if (activeTab === 'COMPLETED' && !['EXECUTED', 'APPROVED', 'REJECTED', 'CANCELLED'].includes(r.stage)) return false;
      if (activeTab === 'EXCEPTIONS' && !r.operationKind.includes('exception')) return false;
      if (activeTab === 'MY_TASKS' && !r.canReview && !r.canFinalize && r.stage !== 'RETURNED') return false;
      if (!q) return true;
      return (
        r.businessRef.toLowerCase().includes(q) ||
        r.subjectLabel.toLowerCase().includes(q) ||
        (r.memberName?.toLowerCase().includes(q) ?? false) ||
        r.makerName.toLowerCase().includes(q) ||
        r.operationKind.toLowerCase().includes(q)
      );
    });
  }, [inboxItems, activeTab, query]);

  async function openWorkflowDetail(item: UnifiedInboxItem) {
    if (item.source !== 'WORKFLOW') return;
    setBusy(true);
    setNotice(undefined);
    try {
      const res = await fetch(`${NIDHI_CUSTOMER_WORKFLOWS_API_PATH}?requestId=${encodeURIComponent(item.id)}`, {
        headers: { 'x-branch-id': activeBranchId },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || copy.approvalError);
      setSelectedDetail(json.data as WorkflowDetail);
      setReviewNotes('');
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.approvalError });
    } finally {
      setBusy(false);
    }
  }

  async function reviewWorkflow(action: 'APPROVE' | 'RETURN' | 'REJECT') {
    if (!selectedDetail) return;
    setBusy(true);
    setNotice(undefined);
    try {
      const res = await fetch(NIDHI_CUSTOMER_WORKFLOWS_API_PATH, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-branch-id': activeBranchId,
        },
        body: JSON.stringify({
          command: 'reviewWorkflow',
          requestId: selectedDetail.id,
          expectedRevision: selectedDetail.revision,
          action,
          notes: reviewNotes.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || copy.approvalError);
      setNotice({ error: false, message: copy.customerReviewSaved });
      setSelectedDetail(null);
      router.refresh();
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.approvalError });
    } finally {
      setBusy(false);
    }
  }

  async function evaluateLegacyRequest(approvalRequestId: string, action: 'APPROVE' | 'REJECT', notes: string, expectedPayloadHash?: string) {
    setBusy(true);
    setNotice(undefined);
    try {
      const res = await fetch(NIDHI_CUSTOMER_GOVERNANCE_API_PATH, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-branch-id': activeBranchId,
        },
        body: JSON.stringify({
          command: 'evaluateApproval',
          approvalRequestId,
          action,
          reviewNotes: notes,
          ...(expectedPayloadHash ? { expectedPayloadHash } : {}),
        }),
      });
      if (!res.ok) throw new Error(res.status === 409 ? copy.customerReviewConflict : copy.approvalError);
      setNotice({ error: false, message: copy.customerReviewSaved });
      router.refresh();
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.approvalError });
    } finally {
      setBusy(false);
    }
  }

  const legacyApprovalById = useMemo(
    () => new Map(data.requests.map((r) => [r.id, r])),
    [data.requests],
  );

  const metrics: MetricItem[] = [
    { id: 'pending', label: copy.pendingApprovalsCount, value: numbers.format(unifiedInbox?.counts.awaitingReview ?? data.queues.pendingApprovals), icon: 'fact_check' },
    { id: 'held-days', label: copy.heldLedgerDaysCount, value: numbers.format(data.queues.heldLedgerDays), icon: 'event_busy' },
    { id: 'settlements', label: copy.reviewSettlementsCount, value: numbers.format(data.queues.reviewSettlements), icon: 'rule' },
    { id: 'payouts', label: copy.unknownPayoutAttemptsCount, value: numbers.format(data.queues.unknownPayoutAttempts), icon: 'warning_amber' },
    { id: 'teller', label: copy.tellerExceptionsCount, value: numbers.format(data.queues.tellerExceptions), icon: 'point_of_sale' },
  ];

  return (
    <div className="workspace-stack">
      <PageHeader
        as="h2"
        title={copy.customerApprovalRequestsTitle}
        subtitle={copy.customerReviewOnly}
        scope={<StatusBadge status="REVIEW_ONLY" label={copy.uiReviewOnlyLabel} />}
      />

      {notice && <InlineNotice tone={notice.error ? 'danger' : 'success'} message={notice.message} />}

      <MetricStrip items={metrics} ariaLabel={copy.opsQueueSummary} />

      <SectionTabs
        ariaLabel={copy.customerApprovalRequestsTitle}
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'ALL', label: copy.customerAllStatuses, count: unifiedInbox?.counts.all ?? data.requests.length, icon: 'list' },
          { id: 'MY_TASKS', label: copy.wp28InboxMyTasks, icon: 'assignment_ind' },
          { id: 'AWAITING_REVIEW', label: copy.wp28InboxAwaitingReview, count: unifiedInbox?.counts.awaitingReview ?? 0, icon: 'pending_actions' },
          { id: 'RETURNED', label: copy.wp28InboxReturned, count: unifiedInbox?.counts.returned ?? 0, icon: 'undo' },
          { id: 'AUTHORIZED', label: copy.wp28InboxAuthorized, count: unifiedInbox?.counts.authorized ?? 0, icon: 'verified' },
          { id: 'COMPLETED', label: copy.wp28InboxCompleted, count: unifiedInbox?.counts.completed ?? 0, icon: 'done_all' },
          { id: 'EXCEPTIONS', label: copy.wp28InboxExceptions, count: unifiedInbox?.counts.exceptions ?? 0, icon: 'warning' },
        ]}
      />

      <section className="card workspace-panel" aria-labelledby="customer-approval-requests-title">
        <div className="card-header">
          <h2 id="customer-approval-requests-title">{copy.customerApprovalRequestsTitle}</h2>
        </div>
        <FilterBar
          copy={copy}
          search={query}
          onSearchChange={setQuery}
          searchPlaceholder={copy.search}
          activeFilterCount={query.trim() ? 1 : 0}
          onClear={() => setQuery('')}
        />
        <div className="nidhi-table-scroll">
          <table className="nidhi-table">
            <thead>
              <tr>
                <th>{copy.customerRequestTypeLabel}</th>
                <th>{copy.customerEntityLabel}</th>
                <th>{copy.statusLabel}</th>
                <th>{copy.customerRequestedByLabel}</th>
                <th>{copy.customerReviewedByLabel}</th>
                <th>{copy.remarksLabel}</th>
                <th>{copy.customerActionsLabel}</th>
              </tr>
            </thead>
            <tbody>
              {filteredWorkflows.length === 0 ? (
                <tr><td colSpan={7}>{copy.customerNoApprovalRequests}</td></tr>
              ) : filteredWorkflows.map((req) => {
                const legacy = req.source === 'APPROVAL_REQUEST' ? legacyApprovalById.get(req.id) : undefined;
                return (
                  <tr key={`${req.source}-${req.id}`}>
                    <td>
                      <div>{req.operationKind}</div>
                      <div className="workspace-cell-secondary">v{req.revision}</div>
                    </td>
                    <td>
                      <div>{req.subjectLabel}</div>
                      <div className="workspace-cell-secondary">
                        {req.businessRef}{req.amount ? ` · ₹${req.amount}` : ''}
                      </div>
                    </td>
                    <td>
                      <StatusBadge
                        status={
                          ['READY_TO_FINALIZE', 'AUTHORIZED', 'EXECUTED', 'APPROVED'].includes(req.stage)
                            ? 'APPROVED'
                            : ['REJECTED', 'RETURNED', 'EXPIRED'].includes(req.stage)
                              ? 'REJECTED'
                              : 'PENDING'
                        }
                        label={req.stage}
                      />
                    </td>
                    <td>
                      {req.makerName}
                      {req.assignedToName && <div className="workspace-cell-secondary">{copy.customerAssignedToLabel} · {req.assignedToName}</div>}
                    </td>
                    <td>{req.checkerName ?? copy.customerNone}</td>
                    <td>{req.reviewNotes ?? req.returnReason ?? copy.customerNone}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
                        {req.source === 'WORKFLOW' && (
                          <>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              disabled={busy || !ready}
                              onClick={() => void openWorkflowDetail(req)}
                            >
                              {copy.policyInspectBtn}
                            </button>
                            <Link
                              href={`${req.remediationPath}?branch=${encodeURIComponent(activeBranchId)}`}
                              className="btn btn-secondary btn-sm"
                            >
                              {copy.wp28OpenWorkspaceBtn}
                            </Link>
                          </>
                        )}
                        {req.source === 'APPROVAL_REQUEST' && reviewerRole === 'checker' && legacy?.canReview && (
                          <form className="workspace-inline-form" onSubmit={(event) => {
                            event.preventDefault();
                            const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
                            const action = submitter?.value;
                            if (action === 'APPROVE' || action === 'REJECT') {
                              const notes = String(new FormData(event.currentTarget).get('reviewNotes') ?? '');
                              void evaluateLegacyRequest(req.id, action, notes, legacy.payloadHash);
                            }
                          }}>
                            <input name="reviewNotes" className="form-control" aria-label={copy.remarksLabel} required minLength={2} maxLength={500} />
                            <button type="submit" value="APPROVE" className="btn btn-primary btn-sm" disabled={busy || !ready}>
                              {copy.customerReviewAcknowledge}
                            </button>
                            <button type="submit" value="REJECT" className="btn btn-secondary btn-sm" disabled={busy || !ready}>
                              {copy.rejectButton}
                            </button>
                          </form>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <Drawer
        open={Boolean(selectedDetail)}
        onClose={() => setSelectedDetail(null)}
        title={selectedDetail ? `${selectedDetail.subjectLabel} (${selectedDetail.businessRef})` : ''}
        closeLabel={copy.uiClose}
      >
        {selectedDetail && (
          <div className="workspace-stack">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
              <StatusBadge status={selectedDetail.stage} label={`${selectedDetail.stage} · v${selectedDetail.revision}`} />
              {selectedDetail.remediationPath && (
                <Link
                  href={`${selectedDetail.remediationPath}?branch=${encodeURIComponent(activeBranchId)}`}
                  className="btn btn-secondary btn-sm"
                >
                  {copy.wp28OpenWorkspaceBtn}
                </Link>
              )}
            </div>

            <ComplianceCheckPanel
              copy={copy}
              checks={selectedDetail.checksJson}
              activeBranchId={activeBranchId}
            />

            <WorkflowTimeline
              copy={copy}
              language={language}
              items={selectedDetail.revisions}
            />

            {reviewerRole === 'checker' && ['SUBMITTED', 'IN_REVIEW'].includes(selectedDetail.stage) && (
              <div className="workspace-panel" style={{ display: 'grid', gap: '0.65rem' }}>
                <label className="workspace-field">
                  <span>{copy.remarksLabel}</span>
                  <textarea
                    className="form-control"
                    rows={3}
                    value={reviewNotes}
                    onChange={(e) => setReviewNotes(e.target.value)}
                    minLength={8}
                    maxLength={500}
                  />
                </label>
                <div className="workspace-form-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy || reviewNotes.trim().length < 8}
                    onClick={() => void reviewWorkflow('APPROVE')}
                  >
                    {copy.wp28ApproveAndVerifyBtn}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={busy || reviewNotes.trim().length < 8}
                    onClick={() => void reviewWorkflow('RETURN')}
                  >
                    {copy.wp28ReturnToMakerBtn}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={busy || reviewNotes.trim().length < 8}
                    onClick={() => void reviewWorkflow('REJECT')}
                  >
                    {copy.rejectButton}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
}
