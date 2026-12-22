'use client';

import { useState } from 'react';
import { ModalDialog } from '@/components/nidhi/ui';
import type { DepositCommandRunner, DepositCopy, DepositsWorkspaceData } from './depositTypes';

type PolicyRevisionRow = DepositsWorkspaceData['policyRevisions'][number];

export default function DepositPolicyRevisionModal({
  open,
  onClose,
  copy,
  businessDate,
  reviewerRole,
  activePolicyVersionId,
  seedRevision,
  busy,
  runCommand,
}: {
  open: boolean;
  onClose: () => void;
  copy: DepositCopy;
  businessDate: string;
  reviewerRole: 'maker' | 'checker' | null;
  activePolicyVersionId: string | null;
  seedRevision: PolicyRevisionRow | null;
  busy: boolean;
  runCommand: DepositCommandRunner;
}) {
  const d = copy.dep;
  const isEditingDraft = Boolean(seedRevision && (seedRevision.status === 'DRAFT' || seedRevision.status === 'RETURNED'));
  const [polFrom, setPolFrom] = useState(seedRevision?.effectiveFrom ?? businessDate);
  const [polTo, setPolTo] = useState(seedRevision?.effectiveTo ?? '2099-12-31');
  const [polMinFd, setPolMinFd] = useState(seedRevision?.minimumFdMonths ?? 6);
  const [polMinRd, setPolMinRd] = useState(seedRevision?.minimumRdMonths ?? 12);
  const [polMaxMonths, setPolMaxMonths] = useState(seedRevision?.maximumMonths ?? 60);
  const [polMaxRate, setPolMaxRate] = useState(seedRevision ? Number(seedRevision.maximumRate).toFixed(2) : '');
  const [polMaxLiab, setPolMaxLiab] = useState(seedRevision?.maximumDepositLiability ?? '');
  const [polNotes, setPolNotes] = useState(seedRevision?.notes ?? '');

  function buildDraft() {
    return {
      ...(isEditingDraft && seedRevision ? { revisionId: seedRevision.id } : {}),
      policyVersionId: seedRevision?.policyVersionId ?? activePolicyVersionId ?? '',
      effectiveFrom: polFrom,
      effectiveTo: polTo,
      minimumFdMonths: polMinFd,
      minimumRdMonths: polMinRd,
      maximumMonths: polMaxMonths,
      maximumRate: polMaxRate.trim(),
      maximumDepositLiability: polMaxLiab.trim(),
      notes: polNotes.trim(),
    };
  }

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={isEditingDraft ? `${d.policyEditorTitle} · v${seedRevision?.revisionNumber ?? ''}` : copy.uiNewPolicyRevision}
      subtitle={d.policyCapCeilingInfo}
      icon="policy"
      size="lg"
      closeLabel={copy.uiClose}
    >
      <div className="workspace-stack">
        <div className="nidhi-modal-grid-3">
          <label className="workspace-field">
            <span>{d.effectiveFromLabel}</span>
            <input type="date" className="form-control" value={polFrom} onChange={(e) => setPolFrom(e.target.value)} />
          </label>
          <label className="workspace-field">
            <span>{d.effectiveToLabel}</span>
            <input type="date" className="form-control" value={polTo} onChange={(e) => setPolTo(e.target.value)} />
          </label>
          <label className="workspace-field">
            <span>{d.maxRatePctLabel}</span>
            <input className="form-control" inputMode="decimal" value={polMaxRate} onChange={(e) => setPolMaxRate(e.target.value)} />
          </label>
          <label className="workspace-field">
            <span>{d.minFdMonthsLabel}</span>
            <input type="number" min={1} max={120} className="form-control" value={polMinFd} onChange={(e) => setPolMinFd(Number(e.target.value))} />
          </label>
          <label className="workspace-field">
            <span>{d.minRdMonthsLabel}</span>
            <input type="number" min={1} max={120} className="form-control" value={polMinRd} onChange={(e) => setPolMinRd(Number(e.target.value))} />
          </label>
          <label className="workspace-field">
            <span>{d.maxMonthsLabel}</span>
            <input type="number" min={1} max={120} className="form-control" value={polMaxMonths} onChange={(e) => setPolMaxMonths(Number(e.target.value))} />
          </label>
          <label className="workspace-field">
            <span>{d.maxLiabilityCapLabel}</span>
            <input className="form-control" inputMode="decimal" value={polMaxLiab} onChange={(e) => setPolMaxLiab(e.target.value)} />
          </label>
          <label className="workspace-field nidhi-span-2">
            <span>{copy.notesLabel}</span>
            <input className="form-control" value={polNotes} onChange={(e) => setPolNotes(e.target.value)} />
          </label>
        </div>

        <div className="workspace-row-actions nidhi-modal-split-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>{copy.uiCancel}</button>
          {reviewerRole === 'maker' && (
            <div className="workspace-row-actions">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busy || !polMaxRate.trim() || !polMaxLiab.trim()}
                onClick={async () => {
                  const res = await runCommand(
                    { command: 'savePolicyRevisionDraft', draft: buildDraft() },
                    { successMessage: copy.dividendSaved },
                  );
                  if (res) onClose();
                }}
              >
                {d.saveDraftBtn}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy || !polMaxRate.trim() || !polMaxLiab.trim()}
                onClick={async () => {
                  const saved = await runCommand(
                    { command: 'savePolicyRevisionDraft', draft: buildDraft() },
                    { silent: true },
                  );
                  const id = typeof saved?.id === 'string' ? saved.id : isEditingDraft ? seedRevision?.id : undefined;
                  if (id) {
                    const submitted = await runCommand(
                      { command: 'submitPolicyRevision', revisionId: id },
                      { successMessage: d.approvalRecordedBadge },
                    );
                    if (submitted) onClose();
                  }
                }}
              >
                {d.submitForReviewBtn}
              </button>
            </div>
          )}
        </div>
      </div>
    </ModalDialog>
  );
}
