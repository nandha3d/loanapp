'use client';

import { useState } from 'react';
import { StatusBadge } from '@/components/nidhi/ui';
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
  policyDecisions: {
    id: string;
    command: string;
    subjectRef: string;
    status: string;
    consumed: boolean;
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
  policyDecisions,
  sendShareCommand,
}: Props) {
  const [txMode, setTxMode] = useState<'TRANSMISSION' | 'REDEMPTION'>('TRANSMISSION');
  const cancellableApps = applications.filter((a) => !a.allotment);
  const activeDecisions = policyDecisions.filter((d) => !d.consumed && d.status === 'ALLOW');
  const debitBankLines = bankLines.filter((l) => l.direction === 'DEBIT');

  return (
    <div className="workspace-grid-2">
      <section className="card workspace-panel" aria-labelledby="customer-authorized-capital-title">
        <div className="card-header">
          <h2 id="customer-authorized-capital-title">{copy.customerAuthorizedCapitalTitle}</h2>
          <StatusBadge
            status={authorizedCapital.current ? 'approved' : 'pending'}
            label={
              authorizedCapital.current
                ? `${authorizedCapital.issuedShares} / ${authorizedCapital.current.authorizedShares}`
                : `${authorizedCapital.issuedShares}`
            }
          />
        </div>
        {authorizedCapital.current && (
          <p className="workspace-muted">
            {copy.customerAuthorizedSharesLabel}: {authorizedCapital.current.authorizedShares} &middot; {copy.customerEffectiveFromLabel}:{' '}
            {authorizedCapital.current.effectiveFrom} ({authorizedCapital.current.reason})
          </p>
        )}

        {reviewerRole === 'maker' && (
          <form
            className="workspace-form-grid"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              void sendShareCommand({
                command: 'proposeAuthorizedCapital',
                authorizedShares: Number(fd.get('authorizedShares') ?? 0),
                nominalValue: String(fd.get('nominalValue') ?? '10.00').trim(),
                effectiveFrom: String(fd.get('effectiveFrom') ?? businessDate),
                evidenceHash: String(fd.get('evidenceHash') ?? '').trim(),
                reason: String(fd.get('reason') ?? '').trim(),
              });
            }}
          >
            <label className="workspace-field">
              <span>{copy.customerAuthorizedSharesLabel}</span>
              <input name="authorizedShares" type="number" min={1} className="form-control" required />
            </label>
            <label className="workspace-field">
              <span>{copy.customerShareNominalValue}</span>
              <input name="nominalValue" className="form-control" defaultValue="10.00" required />
            </label>
            <label className="workspace-field">
              <span>{copy.customerEffectiveFromLabel}</span>
              <input name="effectiveFrom" type="date" className="form-control" defaultValue={businessDate} required />
            </label>
            <label className="workspace-field">
              <span>{copy.customerVoucherReasonLabel}</span>
              <input name="reason" className="form-control" minLength={3} required />
            </label>
            <label className="workspace-field workspace-field--full">
              <span>{copy.approvalHash}</span>
              <input name="evidenceHash" className="form-control" pattern="[a-fA-F0-9]{64}" required />
            </label>
            <div className="workspace-form-actions">
              <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                {copy.customerProposeCapBtn}
              </button>
            </div>
          </form>
        )}

        {reviewerRole === 'checker' && authorizedCapital.pending.length > 0 && (
          <form
            className="workspace-form-grid"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              void sendShareCommand({
                command: 'approveAuthorizedCapital',
                approvalId: String(fd.get('approvalId') ?? ''),
              });
            }}
          >
            <label className="workspace-field workspace-field--full">
              <span>{copy.customerAuthorizedSharesLabel}</span>
              <select name="approvalId" className="form-control" required defaultValue={authorizedCapital.pending[0]?.id ?? ''}>
                {authorizedCapital.pending.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.authorizedShares} &middot; {p.effectiveFrom} ({p.reason})
                  </option>
                ))}
              </select>
            </label>
            <div className="workspace-form-actions">
              <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                {copy.customerApproveCapBtn}
              </button>
            </div>
          </form>
        )}
      </section>

      <section className="card workspace-panel" aria-labelledby="customer-cancel-refund-share-title">
        <div className="card-header">
          <h2 id="customer-cancel-refund-share-title">{copy.customerCancelRefundShareBtn}</h2>
        </div>
        {cancellableApps.length > 0 ? (
          <form
            className="workspace-form-grid"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              const decisionId = String(fd.get('decisionId') ?? '').trim();
              const settlementLineId = String(fd.get('settlementLineId') ?? '').trim();
              void sendShareCommand({
                command: 'cancelOrRefundShareApplication',
                applicationId: String(fd.get('applicationId') ?? ''),
                businessDate: String(fd.get('businessDate') ?? businessDate),
                reason: String(fd.get('reason') ?? '').trim(),
                evidenceHash: String(fd.get('evidenceHash') ?? '').trim(),
                ...(decisionId ? { decisionId } : {}),
                ...(settlementLineId ? { settlementLineId } : {}),
              });
            }}
          >
            <label className="workspace-field">
              <span>{copy.customerShareApplicationsTitle}</span>
              <select name="applicationId" className="form-control" required defaultValue={cancellableApps[0]?.id ?? ''}>
                {cancellableApps.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.memberNumber} &middot; {a.shareCount} ({a.funded ? a.totalAmount : copy.customerReviewPending})
                  </option>
                ))}
              </select>
            </label>
            <label className="workspace-field">
              <span>{copy.opsValueDate}</span>
              <input name="businessDate" type="date" className="form-control" defaultValue={businessDate} required />
            </label>
            <label className="workspace-field">
              <span>{copy.customerVoucherReasonLabel}</span>
              <input name="reason" className="form-control" minLength={3} required />
            </label>
            <label className="workspace-field">
              <span>{copy.approvalHash}</span>
              <input name="evidenceHash" className="form-control" pattern="[a-fA-F0-9]{64}" required />
            </label>
            {reviewerRole === 'checker' && (
              <>
                <label className="workspace-field">
                  <span>{copy.customerPostingDecisionLabel}</span>
                  <select name="decisionId" className="form-control" defaultValue="">
                    <option value="">{copy.customerNone}</option>
                    {activeDecisions
                      .filter((d) => d.command === 'correctFinancialEvent')
                      .map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.command} &middot; {d.subjectRef}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{copy.customerBankLineLabel}</span>
                  <select name="settlementLineId" className="form-control" defaultValue="">
                    <option value="">{copy.customerNone}</option>
                    {debitBankLines.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.postingDate} &middot; {l.reference} &middot; {l.amount}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
            <div className="workspace-form-actions">
              <button type="submit" className="btn btn-secondary" disabled={busy || !ready}>
                {copy.customerCancelRefundShareBtn}
              </button>
            </div>
          </form>
        ) : (
          <p className="workspace-muted">{copy.noShareLifecycle}</p>
        )}
      </section>

      <section className="card workspace-panel workspace-field--full" aria-labelledby="customer-share-transmission-title">
        <div className="card-header">
          <h2 id="customer-share-transmission-title">{copy.customerShareTransmissionTitle}</h2>
        </div>
        {reviewerRole === 'checker' ? (
          <form
            className="workspace-form-grid"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              const mode = String(fd.get('mode') ?? 'TRANSMISSION') as 'TRANSMISSION' | 'REDEMPTION';
              const toMemberId = String(fd.get('toMemberId') ?? '').trim();
              const decisionId = String(fd.get('decisionId') ?? '').trim();
              const allotmentDecisionId = String(fd.get('allotmentDecisionId') ?? '').trim();
              const subscriptionDecisionId = String(fd.get('subscriptionDecisionId') ?? '').trim();
              const settlementLineId = String(fd.get('settlementLineId') ?? '').trim();
              void sendShareCommand({
                command: 'executeShareTransmissionOrRedemption',
                mode,
                memberProfileId: String(fd.get('memberProfileId') ?? ''),
                ...(mode === 'TRANSMISSION' && toMemberId ? { toMemberId } : {}),
                shares: Number(fd.get('shares') ?? 1),
                requestKey: String(fd.get('requestKey') ?? '').trim(),
                businessDate: String(fd.get('businessDate') ?? businessDate),
                evidenceHash: String(fd.get('evidenceHash') ?? '').trim(),
                legalApprovalRef: String(fd.get('legalApprovalRef') ?? '').trim(),
                reason: String(fd.get('reason') ?? '').trim(),
                ...(decisionId ? { decisionId } : {}),
                ...(allotmentDecisionId ? { allotmentDecisionId } : {}),
                ...(subscriptionDecisionId ? { subscriptionDecisionId } : {}),
                ...(settlementLineId ? { settlementLineId } : {}),
              });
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
                <option value="TRANSMISSION">TRANSMISSION</option>
                <option value="REDEMPTION">REDEMPTION</option>
              </select>
            </label>
            <label className="workspace-field">
              <span>{copy.customerFromMemberLabel}</span>
              <select name="memberProfileId" className="form-control" required defaultValue={approvedMembers[0]?.id ?? ''}>
                {approvedMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.memberNumber} &middot; {m.name}
                  </option>
                ))}
              </select>
            </label>
            {txMode === 'TRANSMISSION' && (
              <label className="workspace-field">
                <span>{copy.customerToMemberLabel}</span>
                <select name="toMemberId" className="form-control" defaultValue={approvedMembers[1]?.id ?? ''}>
                  {approvedMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.memberNumber} &middot; {m.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="workspace-field">
              <span>{copy.shares}</span>
              <input name="shares" type="number" min={1} className="form-control" required />
            </label>
            <label className="workspace-field">
              <span>{copy.opsRequestRef}</span>
              <input name="requestKey" className="form-control" required />
            </label>
            <label className="workspace-field">
              <span>{copy.opsValueDate}</span>
              <input name="businessDate" type="date" className="form-control" defaultValue={businessDate} required />
            </label>
            <label className="workspace-field">
              <span>{copy.customerLegalApprovalRefLabel}</span>
              <input name="legalApprovalRef" className="form-control" required />
            </label>
            <label className="workspace-field">
              <span>{copy.customerVoucherReasonLabel}</span>
              <input name="reason" className="form-control" minLength={3} required />
            </label>
            <label className="workspace-field">
              <span>{copy.approvalHash}</span>
              <input name="evidenceHash" className="form-control" pattern="[a-fA-F0-9]{64}" required />
            </label>
            {txMode === 'TRANSMISSION' ? (
              <label className="workspace-field">
                <span>{copy.customerPostingDecisionLabel}</span>
                <select name="decisionId" className="form-control" defaultValue="">
                  <option value="">{copy.customerNone}</option>
                  {activeDecisions
                    .filter((d) => d.command === 'transferShares')
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.command} &middot; {d.subjectRef}
                      </option>
                    ))}
                </select>
              </label>
            ) : (
              <>
                <label className="workspace-field">
                  <span>{copy.customerPostingDecisionLabel} (Allotment)</span>
                  <select name="allotmentDecisionId" className="form-control" defaultValue="">
                    <option value="">{copy.customerNone}</option>
                    {activeDecisions
                      .filter((d) => d.command === 'correctFinancialEvent')
                      .map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.subjectRef} ({d.id.slice(0, 8)})
                        </option>
                      ))}
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{copy.customerPostingDecisionLabel} (Subscription)</span>
                  <select name="subscriptionDecisionId" className="form-control" defaultValue="">
                    <option value="">{copy.customerNone}</option>
                    {activeDecisions
                      .filter((d) => d.command === 'correctFinancialEvent')
                      .map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.subjectRef} ({d.id.slice(0, 8)})
                        </option>
                      ))}
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{copy.customerBankLineLabel}</span>
                  <select name="settlementLineId" className="form-control" defaultValue="">
                    <option value="">{copy.customerNone}</option>
                    {debitBankLines.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.postingDate} &middot; {l.reference} &middot; {l.amount}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
            <div className="workspace-form-actions">
              <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                {txMode === 'TRANSMISSION'
                  ? copy.customerExecuteTransmissionBtn
                  : copy.customerExecuteRedemptionBtn}
              </button>
            </div>
          </form>
        ) : (
          <p className="workspace-muted">{copy.customerCheckerRequiredNote}</p>
        )}
      </section>
    </div>
  );
}
