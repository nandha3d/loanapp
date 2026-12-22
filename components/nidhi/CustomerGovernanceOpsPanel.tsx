'use client';

import { useState } from 'react';
import {
  ActionButton,
  DataTable,
  EmptyState,
  ModalDialog,
  PanelCard,
  StatusBadge,
  type DataColumn,
} from '@/components/nidhi/ui';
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

type CalendarRow = {
  formCode: string;
  periodRef: string;
  dueDate: string;
  status: string;
  srnNumber: string | null;
};

const CATALOGUE_FORM_ID = 'gov-catalogue-form';
const ACCESS_REVIEW_FORM_ID = 'gov-access-review-form';
const REDACTION_FORM_ID = 'gov-redaction-form';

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
  const [calendarRows, setCalendarRows] = useState<CalendarRow[]>([]);
  const [busyLocal, setBusyLocal] = useState(false);

  const [catalogueModalOpen, setCatalogueModalOpen] = useState(false);
  const [accessModalOpen, setAccessModalOpen] = useState(false);
  const [redactionModalOpen, setRedactionModalOpen] = useState(false);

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

  const catalogueColumns: DataColumn<GovernanceOpsData['catalogues'][number]>[] = [
    { key: 'versionCode', label: copy.versionLabel, sortValue: (c) => c.versionCode, render: (c) => <strong>{c.versionCode}</strong> },
    { key: 'rulesCount', label: copy.nidhiRulesCountLabel, sortValue: (c) => c.rulesCount, render: (c) => c.rulesCount },
    { key: 'sourceCitation', label: copy.nidhiSourceCitationLabel, render: (c) => c.sourceCitation },
    { key: 'status', label: copy.statusLabel, sortValue: (c) => c.status, render: (c) => <StatusBadge status={c.status} size="sm" /> },
    {
      key: 'actions',
      label: copy.customerActionsLabel,
      render: (cat) =>
        reviewerRole === 'checker' && cat.status !== 'APPROVED' ? (
          <ActionButton
            variant="primary-pill"
            size="sm"
            disabled={!ready}
            onClick={() => void sendGovernanceCommand({
              command: 'approveRegulatoryCatalogue',
              versionCode: cat.versionCode,
              expectedHash: cat.evidenceHash,
            })}
          >
            {copy.approveBtn}
          </ActionButton>
        ) : copy.customerNone,
    },
  ];

  const calendarColumns: DataColumn<CalendarRow>[] = [
    { key: 'formCode', label: copy.reportCode, sortValue: (c) => c.formCode, render: (c) => <strong>{c.formCode}</strong> },
    { key: 'periodRef', label: copy.nidhiPeriodLabel, sortValue: (c) => c.periodRef, render: (c) => c.periodRef },
    { key: 'dueDate', label: copy.dueDateLabel, sortValue: (c) => c.dueDate, render: (c) => c.dueDate },
    {
      key: 'status',
      label: copy.statusLabel,
      sortValue: (c) => c.status,
      render: (c) => (
        <div className="nidhi-badge-pair">
          <StatusBadge status={c.status} size="sm" />
          {c.srnNumber && <code>{c.srnNumber}</code>}
        </div>
      ),
    },
  ];

  const auditColumns: DataColumn<AuditRow>[] = [
    { key: 'action', label: copy.actionLabel, sortValue: (r) => r.action, render: (r) => <code>{r.action}</code> },
    { key: 'entityType', label: copy.entityTypeLabel, sortValue: (r) => r.entityType, render: (r) => r.entityType },
    { key: 'entityId', label: copy.referenceLabel, render: (r) => <code>{r.entityId ?? copy.customerNone}</code> },
    { key: 'createdAt', label: copy.createdAtLabel, sortValue: (r) => r.createdAt, render: (r) => r.createdAt },
  ];

  const accessColumns: DataColumn<GovernanceOpsData['accessReviews'][number]>[] = [
    { key: 'reviewRef', label: copy.opsRequestRef, sortValue: (ar) => ar.reviewRef, render: (ar) => <code>{ar.reviewRef}</code> },
    { key: 'notes', label: copy.notesLabel, render: (ar) => ar.notes },
    { key: 'status', label: copy.statusLabel, sortValue: (ar) => ar.status, render: (ar) => <StatusBadge status={ar.status} size="sm" /> },
    {
      key: 'actions',
      label: copy.customerActionsLabel,
      render: (ar) =>
        reviewerRole === 'checker' && ar.status !== 'COMPLETED' ? (
          <ActionButton
            variant="primary-pill"
            size="sm"
            disabled={!ready}
            onClick={() => void sendGovernanceCommand({
              command: 'completeAccessReview',
              reviewRef: ar.reviewRef,
              decisionNote: 'Verified active branch assignments',
            })}
          >
            {copy.nidhiCompleteAccessReviewBtn}
          </ActionButton>
        ) : copy.customerNone,
    },
  ];

  const requestColumns: DataColumn<GovernanceOpsData['memberRequests'][number]>[] = [
    { key: 'requestId', label: copy.opsRequestRef, sortValue: (r) => r.requestId, render: (r) => <code>{r.requestId}</code> },
    { key: 'kind', label: copy.entityTypeLabel, sortValue: (r) => r.kind, render: (r) => r.kind },
    { key: 'details', label: copy.notesLabel, render: (r) => r.details },
    { key: 'status', label: copy.statusLabel, sortValue: (r) => r.status, render: (r) => <StatusBadge status={r.status} size="sm" /> },
    {
      key: 'actions',
      label: copy.customerActionsLabel,
      render: (req) =>
        reviewerRole === 'maker' && req.status === 'PENDING_STAFF_VERIFICATION' ? (
          <ActionButton
            variant="secondary"
            size="sm"
            disabled={!ready}
            onClick={() => void sendGovernanceCommand({
              command: 'reviewMemberServiceRequest',
              requestId: req.requestId,
              action: 'VERIFY',
              note: 'Verified member identity and eligibility',
            })}
          >
            {copy.nidhiVerifyRequestBtn}
          </ActionButton>
        ) : reviewerRole === 'checker' && req.status === 'VERIFIED_PENDING_APPROVAL' ? (
          <ActionButton
            variant="primary-pill"
            size="sm"
            disabled={!ready}
            onClick={() => void sendGovernanceCommand({
              command: 'reviewMemberServiceRequest',
              requestId: req.requestId,
              action: 'APPROVE',
              note: 'Approved member service request',
            })}
          >
            {copy.approveBtn}
          </ActionButton>
        ) : copy.customerNone,
    },
  ];

  const grievanceColumns: DataColumn<GovernanceOpsData['memberGrievances'][number]>[] = [
    { key: 'caseId', label: copy.opsRequestRef, sortValue: (g) => g.caseId, render: (g) => <code>{g.caseId}</code> },
    { key: 'category', label: copy.entityTypeLabel, sortValue: (g) => g.category, render: (g) => g.category },
    { key: 'description', label: copy.notesLabel, render: (g) => g.description },
    { key: 'status', label: copy.statusLabel, sortValue: (g) => g.status, render: (g) => <StatusBadge status={g.status} size="sm" /> },
    {
      key: 'actions',
      label: copy.customerActionsLabel,
      render: (grv) =>
        reviewerRole === 'checker' && grv.status !== 'RESOLVED' && grv.status !== 'CLOSED' ? (
          <ActionButton
            variant="primary-pill"
            size="sm"
            disabled={!ready}
            onClick={() => void sendGovernanceCommand({
              command: 'resolveMemberGrievance',
              caseId: grv.caseId,
              status: 'RESOLVED',
              note: 'Resolved after staff review',
            })}
          >
            {copy.nidhiResolveGrievanceBtn}
          </ActionButton>
        ) : copy.customerNone,
    },
  ];

  return (
    <div className="workspace-stack">
      <PanelCard
        id="gov-catalogue-title"
        title={copy.nidhiRegCatalogueTitle}
        icon="menu_book"
        variant="elevated"
        headerAction={(
          <div className="nidhi-compliance-inline-actions">
            <ActionButton
              variant="secondary"
              size="sm"
              icon="event_note"
              disabled={busyLocal || !ready}
              onClick={async () => {
                const data = await callReadCommand({ command: 'getStatutoryFilingCalendar' });
                if (Array.isArray(data)) setCalendarRows(data);
              }}
            >
              {copy.nidhiLoadFilingCalendarBtn}
            </ActionButton>
            {reviewerRole === 'maker' && (
              <ActionButton
                variant="primary-pill"
                size="sm"
                icon="add"
                disabled={!ready}
                onClick={() => setCatalogueModalOpen(true)}
              >
                {copy.nidhiProposeCatalogueBtn}
              </ActionButton>
            )}
          </div>
        )}
      >
        <div className="workspace-stack">
          {governanceOps.catalogues.length === 0 ? (
            <EmptyState icon="menu_book" title={copy.govOpsEmptyCatalogues} />
          ) : (
            <DataTable
              copy={copy}
              rows={governanceOps.catalogues}
              columns={catalogueColumns}
              rowKey={(c) => c.versionCode}
              caption={copy.nidhiRegCatalogueTitle}
              pageSize={10}
              emptyTitle={copy.govOpsEmptyCatalogues}
            />
          )}

          {calendarRows.length > 0 && (
            <div className="workspace-stack nidhi-section-gap-top">
              <h3 className="nidhi-subhead">{copy.govOpsFilingCalendarTitle}</h3>
              <DataTable
                copy={copy}
                rows={calendarRows}
                columns={calendarColumns}
                rowKey={(c) => `${c.formCode}:${c.periodRef}`}
                caption={copy.govOpsFilingCalendarTitle}
                pageSize={12}
                emptyTitle={copy.uiNoRecords}
              />
            </div>
          )}
        </div>
      </PanelCard>

      <PanelCard
        id="gov-audit-explorer-title"
        title={copy.nidhiAuditExplorerTitle}
        icon="manage_search"
        variant="elevated"
      >
        <div className="workspace-stack">
          <div className="nidhi-audit-toolbar">
            <label className="workspace-field nidhi-audit-toolbar__input">
              <span>{copy.entityTypeLabel}</span>
              <input
                className="form-control"
                placeholder={copy.entityTypeLabel}
                value={auditEntityType}
                onChange={(e) => setAuditEntityType(e.target.value)}
              />
            </label>
            <label className="workspace-field nidhi-audit-toolbar__input">
              <span>{copy.nidhiCorrelationFilterLabel}</span>
              <input
                className="form-control"
                placeholder={copy.nidhiCorrelationFilterLabel}
                value={auditCorrelation}
                onChange={(e) => setAuditCorrelation(e.target.value)}
              />
            </label>
            <div className="nidhi-compliance-inline-actions">
              <ActionButton
                variant="secondary"
                size="sm"
                icon="search"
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
              </ActionButton>
              <ActionButton
                variant="primary-pill"
                size="sm"
                icon="verified_user"
                disabled={busyLocal || !ready}
                onClick={async () => {
                  const data = await callReadCommand({ command: 'exportAuditBundle', limit: 50 });
                  if (data?.manifestHash) setAuditManifest(data.manifestHash);
                }}
              >
                {copy.nidhiExportAuditBundleBtn}
              </ActionButton>
            </div>
          </div>

          {auditManifest && (
            <div className="nidhi-manifest-chip">
              <span className="material-icons-outlined nidhi-icon--sm" aria-hidden="true">fingerprint</span>
              <span>SHA-256: {auditManifest}</span>
            </div>
          )}

          {auditRows.length === 0 ? (
            <EmptyState icon="manage_search" title={copy.govOpsEmptyAuditRows} />
          ) : (
            <DataTable
              copy={copy}
              rows={auditRows}
              columns={auditColumns}
              rowKey={(r) => r.id}
              caption={copy.nidhiAuditExplorerTitle}
              pageSize={10}
              emptyTitle={copy.govOpsEmptyAuditRows}
            />
          )}
        </div>
      </PanelCard>

      <PanelCard
        id="gov-access-privacy-title"
        title={copy.nidhiAccessPrivacyTitle}
        icon="admin_panel_settings"
        variant="elevated"
        headerAction={(
          <div className="nidhi-compliance-inline-actions">
            {reviewerRole === 'maker' && (
              <ActionButton
                variant="primary-pill"
                size="sm"
                icon="add_task"
                disabled={!ready}
                onClick={() => setAccessModalOpen(true)}
              >
                {copy.nidhiProposeAccessReviewBtn}
              </ActionButton>
            )}
            {reviewerRole === 'checker' && (
              <ActionButton
                variant="secondary"
                size="sm"
                icon="privacy_tip"
                disabled={!ready}
                onClick={() => setRedactionModalOpen(true)}
              >
                {copy.govOpsRedactionBtn}
              </ActionButton>
            )}
          </div>
        )}
      >
        {governanceOps.accessReviews.length === 0 ? (
          <EmptyState icon="admin_panel_settings" title={copy.govOpsEmptyAccessReviews} />
        ) : (
          <DataTable
            copy={copy}
            rows={governanceOps.accessReviews}
            columns={accessColumns}
            rowKey={(ar) => ar.reviewRef}
            caption={copy.nidhiAccessPrivacyTitle}
            pageSize={10}
            emptyTitle={copy.govOpsEmptyAccessReviews}
          />
        )}
      </PanelCard>

      <PanelCard
        id="gov-portal-requests-title"
        title={copy.nidhiPortalRequestsGrievancesTitle}
        icon="support_agent"
        variant="elevated"
      >
        <div className="workspace-stack">
          {governanceOps.memberRequests.length === 0 ? (
            <EmptyState icon="inbox" title={copy.govOpsEmptyMemberRequests} />
          ) : (
            <DataTable
              copy={copy}
              rows={governanceOps.memberRequests}
              columns={requestColumns}
              rowKey={(r) => r.requestId}
              caption={copy.nidhiPortalRequestsGrievancesTitle}
              pageSize={10}
              emptyTitle={copy.govOpsEmptyMemberRequests}
            />
          )}

          {governanceOps.memberGrievances.length === 0 ? (
            <EmptyState icon="sentiment_satisfied" title={copy.govOpsEmptyMemberGrievances} />
          ) : (
            <div className="nidhi-section-gap-top">
              <DataTable
                copy={copy}
                rows={governanceOps.memberGrievances}
                columns={grievanceColumns}
                rowKey={(g) => g.caseId}
                caption={copy.nidhiPortalRequestsGrievancesTitle}
                pageSize={10}
                emptyTitle={copy.govOpsEmptyMemberGrievances}
              />
            </div>
          )}
        </div>
      </PanelCard>

      {reviewerRole === 'maker' && (
        <ModalDialog
          open={catalogueModalOpen}
          onClose={() => setCatalogueModalOpen(false)}
          title={copy.nidhiProposeCatalogueBtn}
          icon="menu_book"
          size="sm"
          closeLabel={copy.customerCloseBtn}
          footer={(
            <div className="nidhi-compact-modal-actions">
              <ActionButton variant="secondary" size="sm" onClick={() => setCatalogueModalOpen(false)}>
                {copy.customerCloseBtn}
              </ActionButton>
              <ActionButton type="submit" form={CATALOGUE_FORM_ID} variant="primary-pill" size="sm" icon="send" disabled={!ready}>
                {copy.nidhiProposeCatalogueBtn}
              </ActionButton>
            </div>
          )}
        >
          <form
            id={CATALOGUE_FORM_ID}
            className="nidhi-modal-stack-sm"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              void sendGovernanceCommand({
                command: 'proposeRegulatoryCatalogue',
                versionCode: String(fd.get('versionCode') ?? '').trim(),
                rulesCount: Number(fd.get('rulesCount') ?? 13),
                sourceCitation: String(fd.get('sourceCitation') ?? '').trim(),
              });
              setCatalogueModalOpen(false);
            }}
          >
            <label className="workspace-field">
              <span>{copy.versionLabel}</span>
              <input name="versionCode" className="form-control" placeholder={copy.complianceFormPlaceholderCatCode} required />
            </label>
            <label className="workspace-field">
              <span>{copy.nidhiRulesCountLabel}</span>
              <input name="rulesCount" type="number" min={1} className="form-control" required />
            </label>
            <label className="workspace-field">
              <span>{copy.nidhiSourceCitationLabel}</span>
              <input name="sourceCitation" className="form-control" placeholder={copy.complianceFormPlaceholderCitation} required />
            </label>
          </form>
        </ModalDialog>
      )}

      {reviewerRole === 'maker' && (
        <ModalDialog
          open={accessModalOpen}
          onClose={() => setAccessModalOpen(false)}
          title={copy.nidhiProposeAccessReviewBtn}
          icon="admin_panel_settings"
          size="sm"
          closeLabel={copy.customerCloseBtn}
          footer={(
            <div className="nidhi-compact-modal-actions">
              <ActionButton variant="secondary" size="sm" onClick={() => setAccessModalOpen(false)}>
                {copy.customerCloseBtn}
              </ActionButton>
              <ActionButton type="submit" form={ACCESS_REVIEW_FORM_ID} variant="primary-pill" size="sm" icon="send" disabled={!ready}>
                {copy.nidhiProposeAccessReviewBtn}
              </ActionButton>
            </div>
          )}
        >
          <form
            id={ACCESS_REVIEW_FORM_ID}
            className="nidhi-modal-stack-sm"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              void sendGovernanceCommand({
                command: 'proposeAccessReview',
                reviewRef: String(fd.get('reviewRef') ?? '').trim(),
                notes: String(fd.get('notes') ?? '').trim(),
              });
              setAccessModalOpen(false);
            }}
          >
            <label className="workspace-field">
              <span>{copy.opsRequestRef}</span>
              <input name="reviewRef" className="form-control" placeholder={copy.complianceFormPlaceholderReviewRef} required />
            </label>
            <label className="workspace-field">
              <span>{copy.notesLabel}</span>
              <input name="notes" className="form-control" placeholder={copy.complianceFormPlaceholderNotes} required />
            </label>
          </form>
        </ModalDialog>
      )}

      {reviewerRole === 'checker' && (
        <ModalDialog
          open={redactionModalOpen}
          onClose={() => setRedactionModalOpen(false)}
          title={copy.govOpsRedactionBtn}
          icon="privacy_tip"
          size="sm"
          closeLabel={copy.customerCloseBtn}
          footer={(
            <div className="nidhi-compact-modal-actions">
              <ActionButton variant="secondary" size="sm" onClick={() => setRedactionModalOpen(false)}>
                {copy.customerCloseBtn}
              </ActionButton>
              <ActionButton type="submit" form={REDACTION_FORM_ID} variant="primary-pill" size="sm" icon="privacy_tip" disabled={!ready}>
                {copy.nidhiExecutePrivacyRedactionBtn}
              </ActionButton>
            </div>
          )}
        >
          <form
            id={REDACTION_FORM_ID}
            className="nidhi-modal-stack-sm"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              void sendGovernanceCommand({
                command: 'executePrivacyRedaction',
                customerId: String(fd.get('customerId') ?? '').trim(),
              });
              setRedactionModalOpen(false);
            }}
          >
            <label className="workspace-field">
              <span>{copy.nidhiPrivacyRedactionCustomerLabel}</span>
              <input name="customerId" className="form-control" required />
            </label>
          </form>
        </ModalDialog>
      )}
    </div>
  );
}
