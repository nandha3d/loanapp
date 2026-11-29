'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export interface PlayModuleVerificationRow {
  appType: string;
  label: string;
  effectiveStatus: string;
  revision: number;
  jurisdiction: string;
  legalEntityRef: string;
  classification: string;
  evidenceRef: string;
  decisionRef: string;
  capabilities: string[];
  submittedBy: string | null;
  reviewedAt: string | null;
  validUntil: string | null;
  policyCeiling: string[];
}

const REFERENCE_RE = /^[a-zA-Z0-9_-]{3,100}$/;
const OPAQUE_EVIDENCE_RE = /^psv_[a-f0-9]{24}$/;

export default function PlayVerificationClient({
  initialRows,
  currentUserId,
  canReview,
  policyVersion,
  playApiEnabled,
  t,
}: {
  initialRows: PlayModuleVerificationRow[];
  currentUserId: string;
  canReview: boolean;
  policyVersion: string;
  playApiEnabled: boolean;
  t: Record<string, string>;
}) {
  const router = useRouter();
  const [rows, setRows] = useState(initialRows);
  const [busyModule, setBusyModule] = useState<string | null>(null);
  const [uploadingModule, setUploadingModule] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; message: string } | null>(null);

  const [drafts, setDrafts] = useState<Record<string, {
    jurisdiction: string;
    legalEntityRef: string;
    classification: string;
    evidenceRef: string;
    decisionRef: string;
    validUntilDate: string;
    capabilities: string[];
  }>>(() => {
    const fallbackDate = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    return Object.fromEntries(
      initialRows.map((r) => [
        r.appType,
        {
          jurisdiction: r.jurisdiction || 'India',
          legalEntityRef: r.legalEntityRef || '',
          classification: r.classification || '',
          evidenceRef: r.evidenceRef || '',
          decisionRef: r.decisionRef || '',
          validUntilDate: r.validUntil ? r.validUntil.slice(0, 10) : fallbackDate,
          capabilities: r.capabilities.length ? r.capabilities : [...r.policyCeiling],
        },
      ]),
    );
  });

  const updateDraft = (appType: string, patch: Partial<(typeof drafts)[string]>) => {
    setDrafts((prev) => ({
      ...prev,
      [appType]: { ...prev[appType], ...patch },
    }));
  };

  const uploadEvidence = async (appType: string, file: File) => {
    setUploadingModule(appType);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.set('file', file);
      const res = await fetch('/api/admin/play-staff-verification/evidence', {
        method: 'POST',
        body: fd,
      });
      const json = await res.json().catch(() => null);
      const ref = json?.data?.evidenceRef as string | undefined;
      if (!res.ok || !ref) {
        setFeedback({ kind: 'err', message: json?.error?.message || json?.message || 'Upload failed' });
        return;
      }
      updateDraft(appType, { evidenceRef: ref });
      setFeedback({ kind: 'ok', message: `${t.evidenceRefLabel}: ${ref}` });
    } finally {
      setUploadingModule(null);
    }
  };

  const postAction = async (
    row: PlayModuleVerificationRow,
    action: 'submit' | 'approve' | 'reject' | 'suspend',
  ) => {
    const draft = drafts[row.appType];
    if (!draft) return;

    let payload: Record<string, unknown>;
    if (action === 'submit') {
      if (!REFERENCE_RE.test(draft.legalEntityRef.trim()) || !REFERENCE_RE.test(draft.evidenceRef.trim())) {
        setFeedback({ kind: 'err', message: 'Legal Entity Ref and Evidence Ref must be 3–100 alphanumeric/_/- chars.' });
        return;
      }
      payload = {
        action: 'submit',
        revision: row.revision,
        jurisdiction: draft.jurisdiction.trim(),
        legalEntityRef: draft.legalEntityRef.trim(),
        classification: draft.classification.trim(),
        evidenceRef: draft.evidenceRef.trim(),
      };
    } else if (action === 'approve') {
      if (!REFERENCE_RE.test(draft.decisionRef.trim())) {
        setFeedback({ kind: 'err', message: 'Decision Ref must be 3–100 alphanumeric/_/- chars.' });
        return;
      }
      payload = {
        action: 'approve',
        revision: row.revision,
        decisionRef: draft.decisionRef.trim(),
        validUntil: new Date(`${draft.validUntilDate}T23:59:59.000Z`).toISOString(),
        capabilities: draft.capabilities,
      };
    } else {
      if (!REFERENCE_RE.test(draft.decisionRef.trim())) {
        setFeedback({ kind: 'err', message: 'Decision Ref must be 3–100 alphanumeric/_/- chars.' });
        return;
      }
      payload = {
        action,
        revision: row.revision,
        decisionRef: draft.decisionRef.trim(),
      };
    }

    setBusyModule(row.appType);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/play-staff-verification/${encodeURIComponent(row.appType)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setFeedback({ kind: 'err', message: json?.error?.message || json?.message || 'Action failed' });
        return;
      }
      const nextStatus = (json?.data?.status as string) ?? row.effectiveStatus;
      const nextRevision = (json?.data?.revision as number) ?? row.revision + 1;
      setRows((prev) =>
        prev.map((item) =>
          item.appType === row.appType
            ? {
                ...item,
                effectiveStatus: nextStatus,
                revision: nextRevision,
                submittedBy: action === 'submit' ? currentUserId : item.submittedBy,
                evidenceRef: action === 'submit' ? draft.evidenceRef.trim() : item.evidenceRef,
              }
            : item,
        ),
      );
      setFeedback({ kind: 'ok', message: `${row.label}: ${t[`status_${nextStatus}`] || nextStatus} (rev ${nextRevision})` });
      router.refresh();
    } finally {
      setBusyModule(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, paddingBottom: 40 }}>
      <div className="card" style={{ padding: 24, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 16, alignItems: 'center' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 800, color: 'var(--text)' }}>{t.title}</h1>
          <p style={{ margin: '6px 0 0', fontSize: '0.9rem', color: 'var(--text-secondary)', maxWidth: 680 }}>
            {t.subtitle}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <span className="badge" style={{ background: 'var(--primary-light)', color: 'var(--primary)', padding: '6px 12px', borderRadius: 999, fontWeight: 700, fontSize: '0.8rem' }}>
            {t.policyVersion}: {policyVersion}
          </span>
          <span className="badge" style={{ background: playApiEnabled ? 'var(--primary-light)' : 'var(--bg)', color: playApiEnabled ? 'var(--success)' : 'var(--text-secondary)', border: '1px solid var(--border)', padding: '6px 12px', borderRadius: 999, fontWeight: 700, fontSize: '0.8rem' }}>
            {t.globalSwitch}: {playApiEnabled ? t.enabled : t.disabled}
          </span>
          <span className="badge" style={{ background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)', padding: '6px 12px', borderRadius: 999, fontWeight: 700, fontSize: '0.8rem' }}>
            {canReview ? t.reviewerBadge : t.submitterBadge}
          </span>
        </div>
      </div>

      <div className="card" style={{ padding: 14, fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
        {t.makerCheckerHint}
      </div>

      {feedback && (
        <div
          role="status"
          className="card"
          style={{
            padding: 14,
            borderColor: feedback.kind === 'ok' ? 'var(--success)' : 'var(--danger)',
            color: feedback.kind === 'ok' ? 'var(--success)' : 'var(--danger)',
            fontWeight: 600,
          }}
        >
          {feedback.message}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 16 }}>
        {rows.map((row) => {
          const draft = drafts[row.appType];
          const busy = busyModule === row.appType;
          const uploading = uploadingModule === row.appType;
          const statusLabel = t[`status_${row.effectiveStatus}`] || row.effectiveStatus;
          const isSelfSubmitted = row.submittedBy === currentUserId;
          const canApproveNow = canReview && row.effectiveStatus === 'pending' && !isSelfSubmitted && row.policyCeiling.length > 0;
          const canRejectNow = canReview && row.effectiveStatus === 'pending' && !isSelfSubmitted;
          const canSuspendNow = canReview && row.effectiveStatus === 'verified' && !isSelfSubmitted;

          return (
            <div key={row.appType} className="card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: 'var(--text)' }}>{row.label}</h2>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                    {t.revisionLabel} #{row.revision} · {t.ceilingLabel}:{' '}
                    {row.policyCeiling.length ? row.policyCeiling.join(', ') : t.noCeiling}
                  </div>
                </div>
                <span
                  style={{
                    padding: '4px 10px',
                    borderRadius: 999,
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    background: 'var(--bg)',
                    border: '1px solid var(--border)',
                    color: row.effectiveStatus === 'verified' ? 'var(--success)' : row.effectiveStatus === 'pending' ? 'var(--warning)' : 'var(--text-secondary)',
                  }}
                >
                  {statusLabel}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  {t.jurisdictionLabel}
                  <input
                    className="form-control"
                    value={draft.jurisdiction}
                    onChange={(e) => updateDraft(row.appType, { jurisdiction: e.target.value })}
                  />
                </label>
                <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  {t.legalEntityRefLabel}
                  <input
                    className="form-control"
                    placeholder="animazon-udyam-01"
                    value={draft.legalEntityRef}
                    onChange={(e) => updateDraft(row.appType, { legalEntityRef: e.target.value })}
                  />
                </label>
              </div>

              <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                {t.classificationLabel}
                <input
                  className="form-control"
                  placeholder="B2B staff servicing"
                  value={draft.classification}
                  onChange={(e) => updateDraft(row.appType, { classification: e.target.value })}
                />
              </label>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  {t.evidenceRefLabel}
                  <input
                    className="form-control"
                    placeholder="psv_..."
                    value={draft.evidenceRef}
                    onChange={(e) => updateDraft(row.appType, { evidenceRef: e.target.value })}
                  />
                </label>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <label className="btn btn-sm btn-secondary" style={{ cursor: uploading ? 'wait' : 'pointer', margin: 0 }}>
                    {uploading ? t.uploading : t.uploadEvidence}
                    <input
                      type="file"
                      accept="application/pdf,image/jpeg,image/png,image/webp"
                      style={{ display: 'none' }}
                      disabled={uploading}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void uploadEvidence(row.appType, file);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {OPAQUE_EVIDENCE_RE.test(draft.evidenceRef.trim()) && (
                    <a
                      href={`/api/admin/play-staff-verification/evidence?ref=${encodeURIComponent(draft.evidenceRef.trim())}`}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-sm btn-secondary"
                    >
                      {t.viewEvidence}
                    </a>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  disabled={busy}
                  onClick={() => void postAction(row, 'submit')}
                >
                  {busy ? t.submitting : t.submitAction}
                </button>
              </div>

              {canReview && row.effectiveStatus === 'pending' && isSelfSubmitted && (
                <div style={{ fontSize: '0.78rem', color: 'var(--warning)', fontWeight: 600 }}>
                  {t.selfReviewBlocked}
                </div>
              )}

              {(canApproveNow || canRejectNow || canSuspendNow) && (
                <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                      {t.decisionRefLabel}
                      <input
                        className="form-control"
                        placeholder="review-ref-01"
                        value={draft.decisionRef}
                        onChange={(e) => updateDraft(row.appType, { decisionRef: e.target.value })}
                      />
                    </label>
                    <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                      {t.validUntilLabel}
                      <input
                        type="date"
                        className="form-control"
                        value={draft.validUntilDate}
                        onChange={(e) => updateDraft(row.appType, { validUntilDate: e.target.value })}
                      />
                    </label>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {canApproveNow && (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        disabled={busy}
                        onClick={() => void postAction(row, 'approve')}
                      >
                        {t.approveAction}
                      </button>
                    )}
                    {canRejectNow && (
                      <button
                        type="button"
                        className="btn btn-sm btn-secondary"
                        disabled={busy}
                        onClick={() => void postAction(row, 'reject')}
                      >
                        {t.rejectAction}
                      </button>
                    )}
                    {canSuspendNow && (
                      <button
                        type="button"
                        className="btn btn-sm btn-secondary"
                        disabled={busy}
                        onClick={() => void postAction(row, 'suspend')}
                      >
                        {t.suspendAction}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
