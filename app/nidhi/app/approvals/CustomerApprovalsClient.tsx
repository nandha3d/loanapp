'use client';

import { useState, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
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
    subject: string;
    status: string;
    reason: string | null;
    reviewNotes: string | null;
    canReview: boolean;
    requestedBy: string;
    reviewedBy: string | null;
    createdAt: string;
    reviewedAt: string | null;
  }[];
};

function statusBadgeClass(status: string) {
  if (status === 'APPROVED' || status === 'approved') return 'badge badge-approved';
  if (status === 'REJECTED' || status === 'rejected') return 'badge badge-rejected';
  return 'badge badge-pending';
}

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
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();
  const numbers = new Intl.NumberFormat(language);
  const filtered = data.requests.filter(
    (r) => statusFilter === 'ALL' || r.status.toUpperCase() === statusFilter,
  );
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

  async function evaluateRequest(approvalRequestId: string, action: 'APPROVE' | 'REJECT', reviewNotes: string) {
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

  return (
    <div className="workspace-stack">
      {notice && (
        <p className={notice.error ? 'workspace-alert workspace-alert--error' : 'workspace-alert workspace-alert--ok'} role="status">
          {notice.message}
        </p>
      )}

      <section className="workspace-metrics" aria-label={copy.opsQueueSummary}>
        <article className="card workspace-metric">
          <span className="material-icons-outlined" aria-hidden="true">fact_check</span>
          <div><h2 className="stat-label">{copy.pendingApprovalsCount}</h2><p className="stat-value">{numbers.format(data.queues.pendingApprovals)}</p></div>
        </article>
        <article className="card workspace-metric">
          <span className="material-icons-outlined" aria-hidden="true">event_busy</span>
          <div><h2 className="stat-label">{copy.heldLedgerDaysCount}</h2><p className="stat-value">{numbers.format(data.queues.heldLedgerDays)}</p></div>
        </article>
        <article className="card workspace-metric">
          <span className="material-icons-outlined" aria-hidden="true">rule</span>
          <div><h2 className="stat-label">{copy.reviewSettlementsCount}</h2><p className="stat-value">{numbers.format(data.queues.reviewSettlements)}</p></div>
        </article>
        <article className="card workspace-metric">
          <span className="material-icons-outlined" aria-hidden="true">warning_amber</span>
          <div><h2 className="stat-label">{copy.unknownPayoutAttemptsCount}</h2><p className="stat-value">{numbers.format(data.queues.unknownPayoutAttempts)}</p></div>
        </article>
        <article className="card workspace-metric">
          <span className="material-icons-outlined" aria-hidden="true">point_of_sale</span>
          <div><h2 className="stat-label">{copy.tellerExceptionsCount}</h2><p className="stat-value">{numbers.format(data.queues.tellerExceptions)}</p></div>
        </article>
      </section>

      <section className="card workspace-panel" aria-labelledby="customer-approval-requests-title">
        <div className="card-header">
          <h2 id="customer-approval-requests-title">{copy.customerApprovalRequestsTitle}</h2>
          <select
            id="approvals-status-filter"
            name="statusFilter"
            className="form-control"
            aria-label={copy.statusLabel}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{ maxWidth: '12rem' }}
          >
            <option value="ALL">{copy.customerAllStatuses}</option>
            <option value="PENDING">{statusLabels.pending}</option>
            <option value="APPROVED">{statusLabels.approved}</option>
            <option value="REJECTED">{statusLabels.rejected}</option>
          </select>
        </div>
        <p className="workspace-muted">{copy.customerReviewOnly}</p>
        <div className="table-container">
          <table className="table">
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
                  <td>{requestLabels[req.requestType]}</td>
                  <td>{req.subject}</td>
                  <td><span className={statusBadgeClass(req.status)}>{statusLabels[req.status] ?? copy.customerNone}</span></td>
                  <td>{req.requestedBy}</td>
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
                            void evaluateRequest(req.id, action, notes);
                          }
                        }}>
                          <input name="reviewNotes" className="form-control" aria-label={copy.remarksLabel} required minLength={2} maxLength={500} />
                          <button
                            type="submit"
                            value="APPROVE"
                            className="btn btn-primary"
                            disabled={busy || !ready}
                          >
                            {copy.customerReviewAcknowledge}
                          </button>
                          <button
                            type="submit"
                            value="REJECT"
                            className="btn btn-secondary"
                            disabled={busy || !ready}
                          >
                            {copy.rejectButton}
                          </button>
                        </form>
                      ) : (
                        copy.customerNone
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
