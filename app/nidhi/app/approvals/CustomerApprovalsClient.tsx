'use client';

import { useState } from 'react';
import type { en } from '@/i18n/en';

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
  if (status === 'APPROVED') return 'badge badge-approved';
  if (status === 'REJECTED') return 'badge badge-rejected';
  return 'badge badge-pending';
}

export default function CustomerApprovalsClient({
  copy,
  language,
  data,
}: {
  copy: typeof en.nidhi;
  language: string;
  data: ApprovalsData;
}) {
  const [statusFilter, setStatusFilter] = useState('ALL');
  const numbers = new Intl.NumberFormat(language);
  const filtered = data.requests.filter((r) => statusFilter === 'ALL' || r.status === statusFilter);

  return (
    <div className="workspace-stack">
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
                <th>{copy.settlementType}</th>
                <th>{copy.customerEntityLabel}</th>
                <th>{copy.statusLabel}</th>
                <th>{copy.customerRequestedByLabel}</th>
                <th>{copy.customerReviewedByLabel}</th>
                <th>{copy.remarksLabel}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={6}>{copy.customerNoApprovalRequests}</td></tr>
              ) : filtered.map((req) => (
                <tr key={req.id}>
                  <td>{req.requestType}</td>
                  <td>{req.entityType} &middot; {req.entityId.slice(0, 12)}</td>
                  <td><span className={statusBadgeClass(req.status)}>{req.status}</span></td>
                  <td>{req.requestedBy}</td>
                  <td>{req.reviewedBy ?? copy.customerNone}</td>
                  <td>{req.reason ?? '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
