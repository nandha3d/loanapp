'use client';

import { useState } from 'react';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_GOVERNANCE_API_PATH } from '@/lib/nidhi/edition';

export type GovernanceOpsData = {
  catalogues: { versionCode: string; rulesCount: number; sourceCitation: string; evidenceHash: string; status: string }[];
  accessReviews: { reviewRef: string; usersReviewed: number; status: string; notes: string }[];
  incidents: { incidentRef: string; severity: string; summary: string; status: string }[];
  memberRequests: { requestId: string; memberProfileId: string; kind: string; details: string; status: string }[];
  memberGrievances: { caseId: string; memberProfileId: string; category: string; description: string; status: string }[];
  staffGrievances: { ticketRef: string; subject: string; severity: string; status: string }[];
};

type AuditRow = {
  id: string;
  userId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  createdAt: string;
};

export default function CustomerGovernanceOpsPanel({
  copy,
  reviewerRole,
  ready,
  activeBranchId,
  governanceOps,
  sendGovernanceCommand,
}: {
  copy: typeof en.nidhi;
  reviewerRole: 'maker' | 'checker' | null;
  ready: boolean;
  activeBranchId: string;
  governanceOps: GovernanceOpsData;
  sendGovernanceCommand: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const [auditRows, setAuditRows] = useState<AuditRow[]>([]);
  const [auditEntityType, setAuditEntityType] = useState('');
  const [auditCorrelation, setAuditCorrelation] = useState('');
  const [auditManifest, setAuditManifest] = useState('');
  const [calendarRows, setCalendarRows] = useState<{ formCode: string; periodRef: string; dueDate: string; status: string; srnNumber: string | null }[]>([]);
  const [busyLocal, setBusyLocal] = useState(false);

  async function callReadCommand(payload: Record<string, unknown>) {
    setBusyLocal(true);
    try {
      const res = await fetch(NIDHI_CUSTOMER_GOVERNANCE_API_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-branch-id': activeBranchId },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.data) return json.data;
      return null;
    } finally {
      setBusyLocal(false);
    }
  }

  return (
    <div className="workspace-stack">
      <section className="card workspace-panel" aria-labelledby="gov-catalogue-title">
        <div className="card-header">
          <h2 id="gov-catalogue-title">{copy.nidhiRegCatalogueTitle}</h2>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={busyLocal || !ready}
            onClick={async () => {
              const data = await callReadCommand({ command: 'getStatutoryFilingCalendar' });
              if (Array.isArray(data)) setCalendarRows(data);
            }}
          >
            {copy.nidhiLoadFilingCalendarBtn}
          </button>
        </div>
        {reviewerRole === 'maker' && (
          <form
            className="workspace-form-grid"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              void sendGovernanceCommand({
                command: 'proposeRegulatoryCatalogue',
                versionCode: String(fd.get('versionCode') ?? '').trim(),
                rulesCount: Number(fd.get('rulesCount') ?? 13),
                sourceCitation: String(fd.get('sourceCitation') ?? '').trim(),
                evidenceHash: String(fd.get('evidenceHash') ?? '').trim(),
              });
            }}
          >
            <label className="workspace-field">
              <span>{copy.versionLabel}</span>
              <input name="versionCode" className="form-control" defaultValue="reg-cat-2026" required />
            </label>
            <label className="workspace-field">
              <span>{copy.nidhiRulesCountLabel}</span>
              <input name="rulesCount" type="number" min={1} defaultValue={13} className="form-control" required />
            </label>
            <label className="workspace-field">
              <span>{copy.nidhiSourceCitationLabel}</span>
              <input name="sourceCitation" className="form-control" defaultValue="Nidhi Rules 2014 (amended 2022)" required />
            </label>
            <label className="workspace-field">
              <span>{copy.customerEvidenceRefLabel}</span>
              <input name="evidenceHash" className="form-control" pattern="[a-fA-F0-9]{64}" required />
            </label>
            <div className="workspace-form-actions">
              <button type="submit" className="btn btn-primary" disabled={!ready}>
                {copy.nidhiProposeCatalogueBtn}
              </button>
            </div>
          </form>
        )}
        {governanceOps.catalogues.length > 0 && (
          <div className="table-container" style={{ marginTop: 12 }}>
            <table className="table">
              <thead>
                <tr>
                  <th>{copy.versionLabel}</th>
                  <th>{copy.nidhiRulesCountLabel}</th>
                  <th>{copy.nidhiSourceCitationLabel}</th>
                  <th>{copy.statusLabel}</th>
                  <th>{copy.customerActionsLabel}</th>
                </tr>
              </thead>
              <tbody>
                {governanceOps.catalogues.map((cat) => (
                  <tr key={cat.versionCode}>
                    <td>{cat.versionCode}</td>
                    <td>{cat.rulesCount}</td>
                    <td>{cat.sourceCitation}</td>
                    <td><span className={`badge ${cat.status === 'APPROVED' ? 'badge-approved' : 'badge-pending'}`}>{cat.status}</span></td>
                    <td>
                      {reviewerRole === 'checker' && cat.status !== 'APPROVED' ? (
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={!ready}
                          onClick={() => void sendGovernanceCommand({
                            command: 'approveRegulatoryCatalogue',
                            versionCode: cat.versionCode,
                            expectedHash: cat.evidenceHash,
                          })}
                        >
                          {copy.approveBtn}
                        </button>
                      ) : copy.customerNone}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {calendarRows.length > 0 && (
          <div className="table-container" style={{ marginTop: 12 }}>
            <table className="table">
              <thead>
                <tr>
                  <th>{copy.reportCode}</th>
                  <th>{copy.nidhiPeriodLabel}</th>
                  <th>{copy.dueDateLabel}</th>
                  <th>{copy.statusLabel}</th>
                </tr>
              </thead>
              <tbody>
                {calendarRows.map((c) => (
                  <tr key={`${c.formCode}:${c.periodRef}`}>
                    <td>{c.formCode}</td>
                    <td>{c.periodRef}</td>
                    <td>{c.dueDate}</td>
                    <td>{c.status}{c.srnNumber ? ` (${c.srnNumber})` : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card workspace-panel" aria-labelledby="gov-audit-explorer-title">
        <div className="card-header">
          <h2 id="gov-audit-explorer-title">{copy.nidhiAuditExplorerTitle}</h2>
          <div className="workspace-inline-form">
            <input
              className="form-control"
              placeholder={copy.entityTypeLabel}
              value={auditEntityType}
              onChange={(e) => setAuditEntityType(e.target.value)}
            />
            <input
              className="form-control"
              placeholder={copy.nidhiCorrelationFilterLabel}
              value={auditCorrelation}
              onChange={(e) => setAuditCorrelation(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busyLocal || !ready}
              onClick={async () => {
                const data = await callReadCommand({
                  command: 'queryAuditExplorer',
                  ...(auditEntityType.trim() ? { entityType: auditEntityType.trim() } : {}),
                  ...(auditCorrelation.trim() ? { correlationId: auditCorrelation.trim() } : {}),
                  limit: 25,
                });
                if (data?.rows) setAuditRows(data.rows);
              }}
            >
              {copy.nidhiSearchAuditBtn}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={busyLocal || !ready}
              onClick={async () => {
                const data = await callReadCommand({ command: 'exportAuditBundle', limit: 50 });
                if (data?.manifestHash) setAuditManifest(data.manifestHash);
              }}
            >
              {copy.nidhiExportAuditBundleBtn}
            </button>
          </div>
        </div>
        {auditManifest && <p className="workspace-muted">SHA-256: {auditManifest}</p>}
        {auditRows.length > 0 && (
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>{copy.actionLabel}</th>
                  <th>{copy.entityTypeLabel}</th>
                  <th>{copy.referenceLabel}</th>
                  <th>{copy.createdAtLabel}</th>
                </tr>
              </thead>
              <tbody>
                {auditRows.map((r) => (
                  <tr key={r.id}>
                    <td>{r.action}</td>
                    <td>{r.entityType}</td>
                    <td>{r.entityId ?? '-'}</td>
                    <td>{r.createdAt}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card workspace-panel" aria-labelledby="gov-access-privacy-title">
        <div className="card-header">
          <h2 id="gov-access-privacy-title">{copy.nidhiAccessPrivacyTitle}</h2>
        </div>
        {reviewerRole === 'maker' && (
          <form
            className="workspace-form-grid"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              void sendGovernanceCommand({
                command: 'proposeAccessReview',
                reviewRef: String(fd.get('reviewRef') ?? '').trim(),
                notes: String(fd.get('notes') ?? '').trim(),
              });
            }}
          >
            <label className="workspace-field">
              <span>{copy.opsRequestRef}</span>
              <input name="reviewRef" className="form-control" defaultValue="ar-2026-q4" required />
            </label>
            <label className="workspace-field">
              <span>{copy.notesLabel}</span>
              <input name="notes" className="form-control" defaultValue="Quarterly branch access review" required />
            </label>
            <div className="workspace-form-actions">
              <button type="submit" className="btn btn-primary" disabled={!ready}>
                {copy.nidhiProposeAccessReviewBtn}
              </button>
            </div>
          </form>
        )}
        {governanceOps.accessReviews.length > 0 && (
          <div className="table-container" style={{ marginTop: 12 }}>
            <table className="table">
              <thead>
                <tr>
                  <th>{copy.opsRequestRef}</th>
                  <th>{copy.notesLabel}</th>
                  <th>{copy.statusLabel}</th>
                  <th>{copy.customerActionsLabel}</th>
                </tr>
              </thead>
              <tbody>
                {governanceOps.accessReviews.map((ar) => (
                  <tr key={ar.reviewRef}>
                    <td>{ar.reviewRef}</td>
                    <td>{ar.notes}</td>
                    <td>{ar.status}</td>
                    <td>
                      {reviewerRole === 'checker' && ar.status !== 'COMPLETED' ? (
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={!ready}
                          onClick={() => void sendGovernanceCommand({
                            command: 'completeAccessReview',
                            reviewRef: ar.reviewRef,
                            decisionNote: 'Verified active branch assignments',
                          })}
                        >
                          {copy.nidhiCompleteAccessReviewBtn}
                        </button>
                      ) : copy.customerNone}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {reviewerRole === 'checker' && (
          <form
            className="workspace-form-grid"
            style={{ marginTop: 12 }}
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              void sendGovernanceCommand({
                command: 'executePrivacyRedaction',
                customerId: String(fd.get('customerId') ?? '').trim(),
              });
            }}
          >
            <label className="workspace-field">
              <span>{copy.nidhiPrivacyRedactionCustomerLabel}</span>
              <input name="customerId" className="form-control" required />
            </label>
            <div className="workspace-form-actions">
              <button type="submit" className="btn btn-secondary" disabled={!ready}>
                {copy.nidhiExecutePrivacyRedactionBtn}
              </button>
            </div>
          </form>
        )}
      </section>

      <section className="card workspace-panel" aria-labelledby="gov-portal-requests-title">
        <div className="card-header">
          <h2 id="gov-portal-requests-title">{copy.nidhiPortalRequestsGrievancesTitle}</h2>
        </div>
        {governanceOps.memberRequests.length > 0 && (
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>{copy.opsRequestRef}</th>
                  <th>{copy.entityTypeLabel}</th>
                  <th>{copy.notesLabel}</th>
                  <th>{copy.statusLabel}</th>
                  <th>{copy.customerActionsLabel}</th>
                </tr>
              </thead>
              <tbody>
                {governanceOps.memberRequests.map((req) => (
                  <tr key={req.requestId}>
                    <td>{req.requestId}</td>
                    <td>{req.kind}</td>
                    <td>{req.details}</td>
                    <td>{req.status}</td>
                    <td>
                      {reviewerRole === 'maker' && req.status === 'PENDING_STAFF_VERIFICATION' ? (
                        <button
                          type="button"
                          className="btn btn-secondary"
                          disabled={!ready}
                          onClick={() => void sendGovernanceCommand({
                            command: 'reviewMemberServiceRequest',
                            requestId: req.requestId,
                            action: 'VERIFY',
                            note: 'Verified member identity and eligibility',
                          })}
                        >
                          {copy.nidhiVerifyRequestBtn}
                        </button>
                      ) : reviewerRole === 'checker' && req.status === 'VERIFIED_PENDING_APPROVAL' ? (
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={!ready}
                          onClick={() => void sendGovernanceCommand({
                            command: 'reviewMemberServiceRequest',
                            requestId: req.requestId,
                            action: 'APPROVE',
                            note: 'Approved member service request',
                          })}
                        >
                          {copy.approveBtn}
                        </button>
                      ) : copy.customerNone}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {governanceOps.memberGrievances.length > 0 && (
          <div className="table-container" style={{ marginTop: 12 }}>
            <table className="table">
              <thead>
                <tr>
                  <th>{copy.opsRequestRef}</th>
                  <th>{copy.entityTypeLabel}</th>
                  <th>{copy.notesLabel}</th>
                  <th>{copy.statusLabel}</th>
                  <th>{copy.customerActionsLabel}</th>
                </tr>
              </thead>
              <tbody>
                {governanceOps.memberGrievances.map((grv) => (
                  <tr key={grv.caseId}>
                    <td>{grv.caseId}</td>
                    <td>{grv.category}</td>
                    <td>{grv.description}</td>
                    <td>{grv.status}</td>
                    <td>
                      {reviewerRole === 'checker' && grv.status !== 'RESOLVED' && grv.status !== 'CLOSED' ? (
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={!ready}
                          onClick={() => void sendGovernanceCommand({
                            command: 'resolveMemberGrievance',
                            caseId: grv.caseId,
                            status: 'RESOLVED',
                            note: 'Resolved after staff review',
                          })}
                        >
                          {copy.nidhiResolveGrievanceBtn}
                        </button>
                      ) : copy.customerNone}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
