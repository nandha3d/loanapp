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
    entityType: string;
    entityId: string;
    status: string;
    reason: string | null;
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

  async function evaluateRequest(approvalRequestId: string, action: 'APPROVE' | 'REJECT') {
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
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || copy.approvalError);
      setNotice({ error: false, message: copy.dividendSaved });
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
            <option value="PENDING">PENDING</option>
            <option value="APPROVED">APPROVED</option>
            <option value="REJECTED">REJECTED</option>
          </select>
        </div>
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
                  <td>{req.requestType}</td>
                  <td>{req.entityType} &middot; {req.entityId.slice(0, 12)}</td>
                  <td><span className={statusBadgeClass(req.status)}>{req.status}</span></td>
                  <td>{req.requestedBy}</td>
                  <td>{req.reviewedBy ?? copy.customerNone}</td>
                  <td>{req.reason ?? '-'}</td>
                  {reviewerRole === 'checker' && (
                    <td>
                      {req.status.toLowerCase() === 'pending' ? (
                        <div className="workspace-row-actions">
                          <button
                            type="button"
                            className="btn btn-primary"
                            disabled={busy || !ready}
                            onClick={() => void evaluateRequest(req.id, 'APPROVE')}
                          >
                            {copy.approveButton}
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            disabled={busy || !ready}
                            onClick={() => void evaluateRequest(req.id, 'REJECT')}
                          >
                            {copy.rejectButton}
                          </button>
                        </div>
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
