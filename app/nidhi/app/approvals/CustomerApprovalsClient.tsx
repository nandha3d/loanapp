'use client';

import { useMemo, useState, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import {
  FilterBar,
  InlineNotice,
  MetricStrip,
  PageHeader,
  SectionTabs,
  StatusBadge,
  type MetricItem,
} from '@/components/nidhi/ui';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_GOVERNANCE_API_PATH } from '@/lib/nidhi/edition';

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

type ApprovalTab = 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED';

export default function CustomerApprovalsClient({
  copy,
  language,
  activeBranchId,
  reviewerRole,
  data,
}: {
  copy: typeof en.nidhi;
  language: string;
  activeBranchId: string;
  reviewerRole: 'maker' | 'checker' | null;
  data: ApprovalsData;
}) {
  const router = useRouter();
  const ready = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const [statusFilter, setStatusFilter] = useState<ApprovalTab>('ALL');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();
  const numbers = new Intl.NumberFormat(language);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.requests.filter((r) => {
      if (statusFilter !== 'ALL' && r.status.toUpperCase() !== statusFilter) return false;
      if (!q) return true;
      return (
        r.subject.toLowerCase().includes(q) ||
        r.requestType.toLowerCase().includes(q) ||
        r.requestedBy.toLowerCase().includes(q) ||
        (r.assignedTo?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [data.requests, statusFilter, query]);

  const statusLabels: Record<string, string> = {
    pending: copy.customerReviewPending,
    approved: copy.customerReviewAcknowledged,
    rejected: copy.customerReviewRejected,
  };
  const requestLabels: Record<string, string> = {
    loan_sanction: copy.customerReviewLoanSanction,
    post_release_recovery_exception: copy.customerReviewPostRelease,
    cheque_return_reconciliation_exception: copy.customerReviewChequeReturn,
  };

  async function evaluateRequest(approvalRequestId: string, action: 'APPROVE' | 'REJECT', reviewNotes: string, expectedPayloadHash?: string) {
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
          reviewNotes,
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

  const metrics: MetricItem[] = [
    { id: 'pending', label: copy.pendingApprovalsCount, value: numbers.format(data.queues.pendingApprovals), icon: 'fact_check' },
    { id: 'held-days', label: copy.heldLedgerDaysCount, value: numbers.format(data.queues.heldLedgerDays), icon: 'event_busy' },
    { id: 'settlements', label: copy.reviewSettlementsCount, value: numbers.format(data.queues.reviewSettlements), icon: 'rule' },
    { id: 'payouts', label: copy.unknownPayoutAttemptsCount, value: numbers.format(data.queues.unknownPayoutAttempts), icon: 'warning_amber' },
    { id: 'teller', label: copy.tellerExceptionsCount, value: numbers.format(data.queues.tellerExceptions), icon: 'point_of_sale' },
  ];

  const pendingCount = data.requests.filter((r) => r.status.toUpperCase() === 'PENDING').length;
  const approvedCount = data.requests.filter((r) => r.status.toUpperCase() === 'APPROVED').length;
  const rejectedCount = data.requests.filter((r) => r.status.toUpperCase() === 'REJECTED').length;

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
        activeTab={statusFilter}
        onChange={setStatusFilter}
        tabs={[
          { id: 'ALL', label: copy.customerAllStatuses, count: data.requests.length, icon: 'list' },
          { id: 'PENDING', label: statusLabels.pending, count: pendingCount, icon: 'pending_actions' },
          { id: 'APPROVED', label: statusLabels.approved, count: approvedCount, icon: 'verified' },
          { id: 'REJECTED', label: statusLabels.rejected, count: rejectedCount, icon: 'cancel' },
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
                {reviewerRole === 'checker' && <th>{copy.customerActionsLabel}</th>}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={reviewerRole === 'checker' ? 7 : 6}>{copy.customerNoApprovalRequests}</td></tr>
              ) : filtered.map((req) => (
                <tr key={req.id}>
                  <td>{requestLabels[req.requestType] ?? req.requestType}</td>
                  <td>
                    <div>{req.subject}</div>
                    {req.payloadHash && <div className="workspace-cell-secondary"><code>{req.payloadHash.slice(0, 12)}...</code></div>}
                  </td>
                  <td>
                    <StatusBadge
                      status={req.status}
                      label={statusLabels[req.status] ?? copy.customerNone}
                    />
                  </td>
                  <td>
                    {req.requestedBy}
                    {req.assignedTo && <div className="workspace-cell-secondary">{copy.customerAssignedToLabel} · {req.assignedTo}</div>}
                  </td>
                  <td>{req.reviewedBy ?? copy.customerNone}</td>
                  <td>{req.reviewNotes ?? req.reason ?? copy.customerNone}</td>
                  {reviewerRole === 'checker' && (
                    <td>
                      {req.canReview ? (
                        <form className="workspace-inline-form" onSubmit={(event) => {
                          event.preventDefault();
                          const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
                          const action = submitter?.value;
                          if (action === 'APPROVE' || action === 'REJECT') {
                            const notes = String(new FormData(event.currentTarget).get('reviewNotes') ?? '');
                            void evaluateRequest(req.id, action, notes, req.payloadHash);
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
                      ) : (
                        <span className="workspace-cell-secondary">{copy.customerNone}</span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
