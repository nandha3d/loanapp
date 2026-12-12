'use client';

import { useState, useSyncExternalStore, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { InlineNotice, StatusBadge } from '@/components/nidhi/ui';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_REGULATORY_API_PATH } from '@/lib/nidhi/edition';
import type { OfficialRegulatorySourceSpec } from '@/lib/nidhi/regulatorySourceCatalogue';

export type RegulatorySourceArtifactItem = {
  id: string;
  sourceCode: string;
  revision: number;
  title: string;
  issuer: string;
  notificationNumber: string;
  language: string;
  sourceClass: string;
  notificationDate: string | null;
  publicationDate: string | null;
  commencementDate: string | null;
  originalUrl: string;
  finalUrl: string | null;
  httpStatus: number | null;
  retrievedAt: string | null;
  contentType: string | null;
  byteLength: number | null;
  checksumSha256: string | null;
  pageCount: number | null;
  verifiedPagesJson: unknown;
  verificationState: string;
  reviewState: string;
  reviewerRole: string | null;
  reviewedAt: string | null;
  reviewNotes: string | null;
};

export type SourceCompletenessSummary = {
  asOf: string;
  totalCatalogued: number;
  archivedCount: number;
  simulationReviewedCount: number;
  professionallyReviewedCount: number;
  missingOrPendingCodes: string[];
};

export default function RegulatoryLibraryPanel({
  copy,
  activeBranchId,
  reviewerRole,
  completeness,
  inventory,
  artifacts,
  onMutated,
}: {
  copy: typeof en.nidhi;
  activeBranchId: string;
  reviewerRole: 'maker' | 'checker' | null;
  completeness: SourceCompletenessSummary;
  inventory: readonly OfficialRegulatorySourceSpec[];
  artifacts: RegulatorySourceArtifactItem[];
  onMutated: () => void;
}) {
  const [viewerItem, setViewerItem] = useState<{
    inventory?: OfficialRegulatorySourceSpec;
    artifact?: RegulatorySourceArtifactItem;
  } | null>(null);
  const [filterText, setFilterText] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger' | 'info'; message: string } | null>(null);
  const [reviewNotes, setReviewNotes] = useState('Verified official citation metadata and SHA-256 archive checksum.');
  const portalReady = useSyncExternalStore(() => () => {}, () => true, () => false);

  // Maker manual archive import state
  const [importCode, setImportCode] = useState(inventory[0]?.sourceCode ?? 'SRC-ACT');
  const [importUrl, setImportUrl] = useState(inventory[0]?.originalUrl ?? 'https://www.indiacode.nic.in');
  const [importFileBase64, setImportFileBase64] = useState('');

  const artifactByCode = new Map<string, RegulatorySourceArtifactItem>();
  for (const a of artifacts) {
    if (!artifactByCode.has(a.sourceCode)) artifactByCode.set(a.sourceCode, a);
  }

  const rows = inventory.filter((item) => {
    const q = filterText.trim().toLowerCase();
    if (!q) return true;
    return (
      item.sourceCode.toLowerCase().includes(q) ||
      item.title.toLowerCase().includes(q) ||
      item.notificationNumber.toLowerCase().includes(q) ||
      item.issuer.toLowerCase().includes(q)
    );
  });

  async function handleReviewArtifact(artifactId: string, reviewState: 'SIMULATION_REVIEWED' | 'REJECTED') {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(NIDHI_CUSTOMER_REGULATORY_API_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-branch-id': activeBranchId },
        body: JSON.stringify({
          command: 'reviewSource',
          artifactId,
          reviewState,
          reviewerRole: 'COMPLIANCE_CHECKER',
          reviewNotes,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || copy.approvalError);
      setNotice({ tone: 'success', message: copy.wp29SourceReviewSaved });
      setViewerItem(null);
      onMutated();
    } catch (err) {
      setNotice({ tone: 'danger', message: err instanceof Error ? err.message : copy.approvalError });
    } finally {
      setBusy(false);
    }
  }

  async function handleImportArtifact(e: FormEvent) {
    e.preventDefault();
    const meta = inventory.find((i) => i.sourceCode === importCode);
    if (!meta || !importFileBase64) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(NIDHI_CUSTOMER_REGULATORY_API_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-branch-id': activeBranchId },
        body: JSON.stringify({
          command: 'importSource',
          sourceCode: meta.sourceCode,
          title: meta.title,
          issuer: meta.issuer,
          notificationNumber: meta.notificationNumber,
          language: 'en',
          sourceClass: meta.sourceClass,
          notificationDate: meta.notificationDate,
          publicationDate: meta.notificationDate,
          commencementDate: meta.commencementDate,
          originalUrl: importUrl,
          contentType: 'application/pdf',
          contentBase64: importFileBase64,
          pageCount: 1,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || copy.approvalError);
      setNotice({ tone: 'success', message: copy.wp29SourceArchivedSaved });
      setImportFileBase64('');
      onMutated();
    } catch (err) {
      setNotice({ tone: 'danger', message: err instanceof Error ? err.message : copy.approvalError });
    } finally {
      setBusy(false);
    }
  }

  const completeForProfessionalGate =
    completeness.professionallyReviewedCount > 0 && completeness.missingOrPendingCodes.length === 0;
  const completeForSimulation =
    completeness.archivedCount > 0 && completeness.simulationReviewedCount >= completeness.archivedCount;

  return (
    <div className="workspace-stack" data-testid="wp29-regulatory-library">
      <section className="card workspace-panel">
        <div className="card-header">
          <div>
            <h2>{copy.wp29LibraryTitle}</h2>
            <p className="workspace-cell-secondary">{copy.wp29LibrarySubtitle}</p>
          </div>
          <StatusBadge
            status={completeForProfessionalGate ? 'APPROVED' : completeForSimulation ? 'PENDING' : 'REJECTED'}
            label={
              completeForProfessionalGate
                ? copy.wp29ProfReviewedLabel
                : completeForSimulation
                  ? copy.wp29SimReviewedLabel
                  : copy.wp29ArchiveIncompleteLabel
            }
          />
        </div>

        <InlineNotice tone="warning" message={copy.wp29ExternalSignoffPendingNotice} />
        {notice && <InlineNotice tone={notice.tone} message={notice.message} />}

        <div className="workspace-metrics">
          <article className="card workspace-metric">
            <div><h3 className="stat-label">{copy.wp29RequiredSourcesCount}</h3><p className="stat-value">{completeness.totalCatalogued}</p></div>
          </article>
          <article className="card workspace-metric">
            <div><h3 className="stat-label">{copy.wp29VerifiedArchivedCount}</h3><p className="stat-value">{completeness.archivedCount}</p></div>
          </article>
          <article className="card workspace-metric">
            <div><h3 className="stat-label">{copy.wp29SimReviewedCount}</h3><p className="stat-value">{completeness.simulationReviewedCount}</p></div>
          </article>
          <article className="card workspace-metric">
            <div><h3 className="stat-label">{copy.wp29ProfReviewedCount}</h3><p className="stat-value">{completeness.professionallyReviewedCount}</p></div>
          </article>
        </div>

        <div style={{ marginTop: '0.75rem', marginBottom: '0.75rem' }}>
          <input
            type="search"
            className="form-control"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder={copy.wp29SearchPlaceholder}
            aria-label={copy.wp29LibraryTitle}
          />
        </div>

        <div className="nidhi-table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th>{copy.wp29SourceCodeCol}</th>
                <th>{copy.wp29NotificationCol}</th>
                <th>{copy.wp29SourceClassCol}</th>
                <th>{copy.wp29ChecksumCol}</th>
                <th>{copy.wp29StatusCol}</th>
                <th>{copy.wp29ActionsCol}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((item) => {
                const art = artifactByCode.get(item.sourceCode);
                return (
                  <tr key={item.sourceCode}>
                    <td>
                      <strong>{item.sourceCode}</strong>
                      <div className="workspace-cell-secondary">{item.title}</div>
                    </td>
                    <td>
                      <div>{item.notificationNumber}</div>
                      <div className="workspace-cell-secondary">{item.commencementDate ?? item.notificationDate ?? copy.uiUnavailableLabel}</div>
                    </td>
                    <td>{item.sourceClass}</td>
                    <td>
                      {art?.checksumSha256 ? (
                        <code style={{ fontSize: '0.78rem' }}>{art.checksumSha256.slice(0, 14)}…</code>
                      ) : (
                        <span className="workspace-cell-secondary">{copy.wp29NotArchivedYet}</span>
                      )}
                    </td>
                    <td>
                      <StatusBadge
                        status={
                          art?.reviewState === 'PROFESSIONALLY_REVIEWED'
                            ? 'APPROVED'
                            : art?.reviewState === 'SIMULATION_REVIEWED'
                              ? 'PENDING'
                              : item.sourceClass === 'DISCOVERY_PORTAL'
                                ? 'REJECTED'
                                : 'PENDING'
                        }
                        label={art?.reviewState ?? (item.sourceClass === 'DISCOVERY_PORTAL' ? 'PORTAL_DISCOVERY_ONLY' : 'PENDING_ARCHIVE')}
                      />
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setViewerItem({ inventory: item, artifact: art })}
                      >
                        {copy.wp29ViewDocumentBtn}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {reviewerRole === 'maker' && (
        <section className="card workspace-panel">
          <div className="card-header">
            <h3>{copy.wp29ImportSourceTitle}</h3>
          </div>
          <form onSubmit={handleImportArtifact} className="workspace-form-grid">
            <label className="workspace-field">
              <span>{copy.wp29SourceCodeCol}</span>
              <select
                className="form-control"
                value={importCode}
                onChange={(e) => {
                  const next = e.target.value;
                  setImportCode(next);
                  const found = inventory.find((i) => i.sourceCode === next);
                  if (found) setImportUrl(found.originalUrl);
                }}
              >
                {inventory.filter((i) => i.sourceClass !== 'DISCOVERY_PORTAL').map((i) => (
                  <option key={i.sourceCode} value={i.sourceCode}>{i.sourceCode} — {i.title}</option>
                ))}
              </select>
            </label>
            <label className="workspace-field">
              <span>{copy.customerSourceUrlLabel}</span>
              <input type="url" className="form-control" value={importUrl} onChange={(e) => setImportUrl(e.target.value)} required />
            </label>
            <label className="workspace-field">
              <span>{copy.wp29SelectPdfFileLabel}</span>
              <input
                type="file"
                accept="application/pdf,.pdf"
                className="form-control"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    const str = String(reader.result ?? '');
                    const b64 = str.includes(',') ? str.split(',')[1] : str;
                    setImportFileBase64(b64);
                  };
                  reader.readAsDataURL(file);
                }}
              />
            </label>
            <div className="workspace-form-actions">
              <button type="submit" className="btn btn-primary" disabled={busy || !importFileBase64}>
                {copy.wp29ArchiveDocumentBtn}
              </button>
            </div>
          </form>
        </section>
      )}

      {portalReady && viewerItem &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={copy.wp29DocViewerTitle}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 1200,
              background: 'rgba(15, 23, 42, 0.55)',
              display: 'flex',
              justifyContent: 'flex-end',
            }}
            onClick={() => setViewerItem(null)}
          >
            <div
              className="card"
              style={{
                width: 'min(560px, 96vw)',
                height: '100%',
                overflowY: 'auto',
                padding: '1.25rem',
                borderRadius: 0,
                background: 'var(--surface, #ffffff)',
                color: 'var(--text, #0f172a)',
                borderLeft: '1px solid var(--border, #e2e8f0)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <h3 style={{ margin: 0 }}>{viewerItem.inventory?.sourceCode ?? viewerItem.artifact?.sourceCode} — {copy.wp29DocViewerTitle}</h3>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setViewerItem(null)}>
                  {copy.wp29CloseBtn}
                </button>
              </div>
              <dl className="workspace-kv-list">
                <div><dt>{copy.wp29NotificationCol}</dt><dd>{viewerItem.artifact?.notificationNumber ?? viewerItem.inventory?.notificationNumber}</dd></div>
                <div><dt>{copy.wp29IssuerLabel}</dt><dd>{viewerItem.artifact?.issuer ?? viewerItem.inventory?.issuer}</dd></div>
                <div><dt>{copy.wp29SourceClassCol}</dt><dd>{viewerItem.artifact?.sourceClass ?? viewerItem.inventory?.sourceClass}</dd></div>
                <div>
                  <dt>{copy.customerSourceUrlLabel}</dt>
                  <dd>
                    <a
                      href={viewerItem.artifact?.originalUrl ?? viewerItem.inventory?.originalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {viewerItem.artifact?.originalUrl ?? viewerItem.inventory?.originalUrl}
                    </a>
                  </dd>
                </div>
                <div><dt>{copy.fileChecksum}</dt><dd><code style={{ wordBreak: 'break-all' }}>{viewerItem.artifact?.checksumSha256 ?? copy.wp29NotArchivedYet}</code></dd></div>
                <div><dt>{copy.wp29VerificationStateLabel}</dt><dd>{viewerItem.artifact?.verificationState ?? 'PENDING_ARCHIVE'}</dd></div>
                <div><dt>{copy.wp29ReviewStateLabel}</dt><dd>{viewerItem.artifact?.reviewState ?? 'PENDING_REVIEW'}</dd></div>
              </dl>

              {viewerItem.artifact && (
                <div className="workspace-stack" style={{ marginTop: '1rem' }}>
                  <a
                    className="btn btn-primary btn-sm"
                    href={`${NIDHI_CUSTOMER_REGULATORY_API_PATH}?action=downloadSourceArchive&sourceId=${encodeURIComponent(viewerItem.artifact.id)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {copy.wp29DownloadVerifiedPdfBtn}
                  </a>
                  {reviewerRole === 'checker' && viewerItem.artifact.reviewState === 'PENDING_REVIEW' && (
                    <div className="workspace-stack" style={{ paddingTop: '0.75rem', borderTop: '1px solid var(--border, #e2e8f0)' }}>
                      <label className="workspace-field">
                        <span>{copy.remarksLabel}</span>
                        <input type="text" className="form-control" value={reviewNotes} onChange={(e) => setReviewNotes(e.target.value)} />
                      </label>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => void handleReviewArtifact(viewerItem.artifact!.id, 'SIMULATION_REVIEWED')}>
                          {copy.wp29ApproveSimReviewBtn}
                        </button>
                        <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => void handleReviewArtifact(viewerItem.artifact!.id, 'REJECTED')}>
                          {copy.wp29RejectBtn}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
