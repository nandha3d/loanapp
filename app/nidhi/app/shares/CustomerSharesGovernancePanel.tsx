'use client';

import { useState } from 'react';
import { ActionButton, DataTable, ModalDialog, PanelCard, StatusBadge, type DataColumn } from '@/components/nidhi/ui';
import { formRequestKey } from '@/components/nidhi/workflow/requestKey';
import type { en } from '@/i18n/en';

type Props = {
  copy: typeof en.nidhi;
  busy: boolean;
  ready: boolean;
  businessDate: string;
  reviewerRole: 'maker' | 'checker' | null;
  authorizedCapital: {
    issuedShares: number;
    current: {
      id: string;
      authorizedShares: number;
      nominalValue: string;
      effectiveFrom: string;
      reason: string;
    } | null;
    pending: {
      id: string;
      authorizedShares: number;
      nominalValue: string;
      effectiveFrom: string;
      reason: string;
    }[];
  };
  applications: {
    id: string;
    memberNumber: string;
    memberName: string;
    shareCount: number;
    totalAmount: string;
    funded: boolean;
    allotment: { id: string } | null;
  }[];
  approvedMembers: { id: string; memberNumber: string; name: string; customerCode: string }[];
  bankLines: {
    id: string;
    postingDate: string;
    reference: string;
    direction: 'CREDIT' | 'DEBIT';
    amount: string;
    bankLabel: string;
  }[];
  sendShareCommand: (payload: Record<string, unknown>, onSuccess?: () => void) => Promise<void>;
};

export default function CustomerSharesGovernancePanel({
  copy,
  busy,
  ready,
  businessDate,
  reviewerRole,
  authorizedCapital,
  applications,
  approvedMembers,
  bankLines,
  sendShareCommand,
}: Props) {
  const [capModalOpen, setCapModalOpen] = useState(false);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txMode, setTxMode] = useState<'TRANSMISSION' | 'REDEMPTION'>('TRANSMISSION');
  const cancellableApps = applications.filter((a) => !a.allotment);
  const debitBankLines = bankLines.filter((l) => l.direction === 'DEBIT');

  const pendingColumns: DataColumn<Props['authorizedCapital']['pending'][number]>[] = [
    { key: 'shares', label: copy.customerAuthorizedSharesLabel, align: 'right', render: (p) => p.authorizedShares },
    { key: 'nominal', label: copy.customerShareNominalValue, align: 'right', render: (p) => p.nominalValue },
    { key: 'effective', label: copy.customerEffectiveFromLabel, render: (p) => p.effectiveFrom },
    { key: 'reason', label: copy.customerVoucherReasonLabel, render: (p) => p.reason },
    ...(reviewerRole === 'checker'
      ? [{
          key: 'actions',
          label: copy.customerActionsLabel,
          render: (p: Props['authorizedCapital']['pending'][number]) => (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={busy || !ready}
              onClick={() => void sendShareCommand({ command: 'approveAuthorizedCapital', approvalId: p.id })}
            >
              {copy.customerApproveCapBtn}
            </button>
          ),
        }]
      : []),
  ];

  return (
    <div className="workspace-stack">
      <div className="nidhi-gov-cards">
        <PanelCard
          variant="elevated"
          size="md"
          icon="account_balance"
          iconTone="primary"
          title={copy.customerAuthorizedCapitalTitle}
          headerAction={reviewerRole === 'maker' ? (
            <ActionButton
              type="button"
              variant="primary-pill"
              size="sm"
              icon="edit"
              disabled={busy || !ready}
              onClick={() => setCapModalOpen(true)}
            >
              {copy.customerProposeCapBtn}
            </ActionButton>
          ) : undefined}
        >
          <dl className="nidhi-kpi-grid-2">
            <div className="nidhi-kpi-tile">
              <dt>{copy.memberOnboarding.allottedSharesMetric}</dt>
              <dd>{authorizedCapital.issuedShares}</dd>
            </div>
            <div className="nidhi-kpi-tile">
              <dt>{copy.customerAuthorizedSharesLabel}</dt>
              <dd>{authorizedCapital.current?.authorizedShares ?? '—'}</dd>
            </div>
            {authorizedCapital.current && (
              <>
                <div className="nidhi-kpi-tile">
                  <dt>{copy.customerEffectiveFromLabel}</dt>
                  <dd>{authorizedCapital.current.effectiveFrom}</dd>
                </div>
                <div className="nidhi-kpi-tile">
                  <dt>{copy.customerVoucherReasonLabel}</dt>
                  <dd>{authorizedCapital.current.reason}</dd>
                </div>
              </>
            )}
          </dl>
          {!authorizedCapital.current && (
            <StatusBadge status="PENDING" label={copy.policyPending} />
          )}
        </PanelCard>

        <PanelCard
          variant="elevated"
          size="md"
          icon="undo"
          iconTone="warning"
          title={copy.customerCancelRefundShareBtn}
          headerAction={cancellableApps.length > 0 && reviewerRole ? (
            <ActionButton
              type="button"
              variant="outline-pill"
              size="sm"
              icon="cancel"
              disabled={busy || !ready}
              onClick={() => setCancelModalOpen(true)}
            >
              {copy.customerCancelRefundShareBtn}
            </ActionButton>
          ) : undefined}
        >
          <dl className="nidhi-kpi-grid-2">
            <div className="nidhi-kpi-tile">
              <dt>{copy.customerShareApplicationsTitle}</dt>
              <dd>{cancellableApps.length}</dd>
            </div>
            <div className="nidhi-kpi-tile">
              <dt>{copy.statusLabel}</dt>
              <dd>{cancellableApps.length > 0 ? copy.policyPending : copy.policyApproved}</dd>
            </div>
          </dl>
          {cancellableApps.length === 0 && (
            <p className="workspace-muted">{copy.noShareLifecycle}</p>
          )}
        </PanelCard>

        <PanelCard
          variant="elevated"
          size="md"
          icon="swap_horizontal_circle"
          iconTone="info"
          title={copy.customerShareTransmissionTitle}
          headerAction={reviewerRole === 'checker' ? (
            <ActionButton
              type="button"
              variant="primary-pill"
              size="sm"
              icon="gavel"
              disabled={busy || !ready}
              onClick={() => setTxModalOpen(true)}
            >
              {copy.customerShareTransmissionTitle}
            </ActionButton>
          ) : undefined}
        >
          <p className="workspace-muted">
            {reviewerRole === 'checker' ? copy.uiTxModeHint : copy.customerCheckerRequiredNote}
          </p>
          <div className="workspace-row-actions">
            <StatusBadge status="INFO" tone="info" label={copy.uiTxTransmission} />
            <StatusBadge status="INFO" tone="neutral" label={copy.uiTxRedemption} />
          </div>
        </PanelCard>
      </div>

      {authorizedCapital.pending.length > 0 && (
        <section aria-labelledby="customer-pending-cap-title">
          <h2 id="customer-pending-cap-title" className="sr-only">{copy.customerAuthorizedCapitalTitle}</h2>
          <DataTable
            copy={copy}
            rows={authorizedCapital.pending}
            columns={pendingColumns}
            rowKey={(p) => p.id}
            caption={`${copy.customerAuthorizedCapitalTitle} · ${copy.policyPending}`}
            emptyTitle={copy.noShareLifecycle}
          />
        </section>
      )}

      <ModalDialog
        open={capModalOpen}
        onClose={() => setCapModalOpen(false)}
        title={copy.customerProposeCapBtn}
        icon="account_balance"
        size="md"
        closeLabel={copy.uiClose}
      >
        <form
          className="workspace-form-grid"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            void sendShareCommand({
              command: 'proposeAuthorizedCapital',
              authorizedShares: Number(fd.get('authorizedShares') ?? 0),
              nominalValue: String(fd.get('nominalValue') ?? authorizedCapital.current?.nominalValue ?? '10.00').trim(),
              effectiveFrom: String(fd.get('effectiveFrom') ?? businessDate),
              reason: String(fd.get('reason') ?? '').trim(),
            }, () => setCapModalOpen(false));
          }}
        >
          <label className="workspace-field">
            <span>{copy.customerAuthorizedSharesLabel}</span>
            <input name="authorizedShares" type="number" min={1} className="form-control" defaultValue={authorizedCapital.current?.authorizedShares} required />
          </label>
          <label className="workspace-field">
            <span>{copy.customerShareNominalValue}</span>
            <input name="nominalValue" className="form-control" defaultValue={authorizedCapital.current?.nominalValue ?? '10.00'} required />
          </label>
          <label className="workspace-field">
            <span>{copy.customerEffectiveFromLabel}</span>
            <input name="effectiveFrom" type="date" className="form-control" defaultValue={businessDate} required />
          </label>
          <label className="workspace-field">
            <span>{copy.customerVoucherReasonLabel}</span>
            <input name="reason" className="form-control" minLength={3} required />
          </label>
          <div className="workspace-form-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setCapModalOpen(false)}>{copy.uiCancel}</button>
            <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
              {copy.customerProposeCapBtn}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={cancelModalOpen}
        onClose={() => setCancelModalOpen(false)}
        title={copy.customerCancelRefundShareBtn}
        icon="undo"
        size="md"
        closeLabel={copy.uiClose}
      >
        <form
          className="workspace-form-grid"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const settlementLineId = String(fd.get('settlementLineId') ?? '').trim();
            void sendShareCommand({
              command: 'cancelOrRefundShareApplication',
              applicationId: String(fd.get('applicationId') ?? ''),
              businessDate: String(fd.get('businessDate') ?? businessDate),
              reason: String(fd.get('reason') ?? '').trim(),
              ...(settlementLineId ? { settlementLineId } : {}),
            }, () => setCancelModalOpen(false));
          }}
        >
          <label className="workspace-field">
            <span>{copy.customerShareApplicationsTitle}</span>
            <select name="applicationId" className="form-control" required defaultValue={cancellableApps[0]?.id ?? ''}>
              {cancellableApps.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.memberNumber} · {a.memberName} ({a.shareCount})
                </option>
              ))}
            </select>
          </label>
          <label className="workspace-field">
            <span>{copy.opsValueDate}</span>
            <input name="businessDate" type="date" className="form-control" defaultValue={businessDate} required />
          </label>
          <label className="workspace-field workspace-field--full">
            <span>{copy.customerVoucherReasonLabel}</span>
            <input name="reason" className="form-control" minLength={3} required />
          </label>
          {reviewerRole === 'checker' && (
            <label className="workspace-field workspace-field--full">
              <span>{copy.customerBankLineLabel}</span>
              <select name="settlementLineId" className="form-control" defaultValue="">
                <option value="">{copy.customerNone}</option>
                {debitBankLines.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.postingDate} · {l.reference} · {l.amount}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="workspace-form-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setCancelModalOpen(false)}>{copy.uiCancel}</button>
            <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
              {copy.customerCancelRefundShareBtn}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        title={copy.customerShareTransmissionTitle}
        icon="swap_horizontal_circle"
        size="lg"
        closeLabel={copy.uiClose}
      >
        <form
          className="nidhi-modal-grid-3"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const mode = String(fd.get('mode') ?? 'TRANSMISSION') as 'TRANSMISSION' | 'REDEMPTION';
            const toMemberId = String(fd.get('toMemberId') ?? '').trim();
            const settlementLineId = String(fd.get('settlementLineId') ?? '').trim();
            void sendShareCommand({
              command: 'executeShareTransmissionOrRedemption',
              mode,
              memberProfileId: String(fd.get('memberProfileId') ?? ''),
              ...(mode === 'TRANSMISSION' && toMemberId ? { toMemberId } : {}),
              shares: Number(fd.get('shares') ?? 1),
              requestKey: formRequestKey(e.currentTarget),
              businessDate: String(fd.get('businessDate') ?? businessDate),
              legalApprovalRef: String(fd.get('legalApprovalRef') ?? '').trim(),
              reason: String(fd.get('reason') ?? '').trim(),
              ...(settlementLineId ? { settlementLineId } : {}),
            }, () => setTxModalOpen(false));
          }}
        >
          <label className="workspace-field">
            <span>{copy.customerTraceKindLabel}</span>
            <select
              name="mode"
              className="form-control"
              value={txMode}
              onChange={(e) => setTxMode(e.target.value as 'TRANSMISSION' | 'REDEMPTION')}
            >
              <option value="TRANSMISSION">{copy.uiTxTransmission}</option>
              <option value="REDEMPTION">{copy.uiTxRedemption}</option>
            </select>
          </label>
          <label className="workspace-field">
            <span>{copy.customerFromMemberLabel}</span>
            <select name="memberProfileId" className="form-control" required defaultValue={approvedMembers[0]?.id ?? ''}>
              {approvedMembers.map((m) => (
                <option key={m.id} value={m.id}>{m.memberNumber} · {m.name}</option>
              ))}
            </select>
          </label>
          {txMode === 'TRANSMISSION' && (
            <label className="workspace-field">
              <span>{copy.customerToMemberLabel}</span>
              <select name="toMemberId" className="form-control" defaultValue={approvedMembers[1]?.id ?? ''}>
                {approvedMembers.map((m) => (
                  <option key={m.id} value={m.id}>{m.memberNumber} · {m.name}</option>
                ))}
              </select>
            </label>
          )}
          <label className="workspace-field">
            <span>{copy.shares}</span>
            <input name="shares" type="number" min={1} className="form-control" required />
          </label>
          <label className="workspace-field">
            <span>{copy.opsValueDate}</span>
            <input name="businessDate" type="date" className="form-control" defaultValue={businessDate} required />
          </label>
          <label className="workspace-field">
            <span>{copy.customerLegalApprovalRefLabel}</span>
            <input name="legalApprovalRef" className="form-control" required />
          </label>
          <label className="workspace-field workspace-field--full">
            <span>{copy.customerVoucherReasonLabel}</span>
            <input name="reason" className="form-control" minLength={3} required />
          </label>
          {txMode === 'REDEMPTION' && (
            <label className="workspace-field workspace-field--full">
              <span>{copy.customerBankLineLabel}</span>
              <select name="settlementLineId" className="form-control" defaultValue="">
                <option value="">{copy.customerNone}</option>
                {debitBankLines.map((l) => (
                  <option key={l.id} value={l.id}>{l.postingDate} · {l.reference} · {l.amount}</option>
                ))}
              </select>
            </label>
          )}
          <div className="workspace-form-actions nidhi-span-all">
            <button type="button" className="btn btn-secondary" onClick={() => setTxModalOpen(false)}>{copy.uiCancel}</button>
            <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
              {txMode === 'TRANSMISSION'
                ? copy.customerExecuteTransmissionBtn
                : copy.customerExecuteRedemptionBtn}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
