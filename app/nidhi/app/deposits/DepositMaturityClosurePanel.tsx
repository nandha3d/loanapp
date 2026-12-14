'use client';

import { useState } from 'react';
import { StatusBadge } from '@/components/nidhi/ui';
import {
  formatDepositInr,
  type DepositCommandRunner,
  type DepositCopy,
  type DepositsWorkspaceData,
} from './depositTypes';

export default function DepositMaturityClosurePanel({
  copy,
  language,
  businessDate,
  reviewerRole,
  data,
  initialAccountId,
  busy,
  runCommand,
}: {
  copy: DepositCopy;
  language: string;
  businessDate: string;
  reviewerRole: 'maker' | 'checker' | null;
  data: DepositsWorkspaceData;
  initialAccountId?: string;
  busy: boolean;
  runCommand: DepositCommandRunner;
}) {
  const d = copy.dep;
  const activeOrMaturedAccounts = data.accounts.filter((a) => a.status === 'active' || a.status === 'matured_unpaid');
  const [accountId, setAccountId] = useState(initialAccountId ?? activeOrMaturedAccounts[0]?.id ?? '');
  const [settlementType, setSettlementType] = useState<'NORMAL_MATURITY' | 'PREMATURE_CLOSURE' | 'DECEASED_CLAIM'>('NORMAL_MATURITY');
  const [requestedDate, setRequestedDate] = useState(businessDate);
  const [claimantName, setClaimantName] = useState('');
  const [claimantRelation, setClaimantRelation] = useState('');
  const [selectedDebitLineId, setSelectedDebitLineId] = useState(
    data.bankLines.find((l) => l.direction === 'DEBIT')?.id ?? '',
  );
  const [renewProductCode, setRenewProductCode] = useState(data.products[0]?.productCode ?? '');
  const [renewTenure, setRenewTenure] = useState<number>(data.products[0]?.minimumMonths ?? 12);
  const [lastQuoted, setLastQuoted] = useState<Record<string, unknown> | null>(null);

  const selectedAccount = data.accounts.find((a) => a.id === accountId) ?? null;
  const debitLines = data.bankLines.filter((l) => l.direction === 'DEBIT');

  return (
    <div className="workspace-stack">
      <div className="dep-grid-2">
        <div className="dep-card">
          <div className="dep-cardhead">
            <h2>{d.maturitySettlementTitle}</h2>
            <StatusBadge status="PENDING" label={selectedAccount?.status ?? copy.customerNone} />
          </div>
          <div className="workspace-form-grid">
            <label className="workspace-field">
              <span>{d.depositAccountColLabel}</span>
              <select className="form-control" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                {activeOrMaturedAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.accountNumber} ({a.kind}) — {a.memberName} · {a.maturityDate}
                  </option>
                ))}
              </select>
            </label>
            <label className="workspace-field">
              <span>{copy.customerTraceKindLabel}</span>
              <select className="form-control" value={settlementType} onChange={(e) => setSettlementType(e.target.value as typeof settlementType)}>
                <option value="NORMAL_MATURITY">NORMAL_MATURITY</option>
                <option value="PREMATURE_CLOSURE">PREMATURE_CLOSURE</option>
                <option value="DECEASED_CLAIM">DECEASED_CLAIM</option>
              </select>
            </label>
            <label className="workspace-field">
              <span>{copy.opsValueDate}</span>
              <input type="date" className="form-control" value={requestedDate} onChange={(e) => setRequestedDate(e.target.value)} />
            </label>
            {settlementType === 'DECEASED_CLAIM' && (
              <>
                <label className="workspace-field"><span>Claimant Name</span>
                  <input className="form-control" value={claimantName} onChange={(e) => setClaimantName(e.target.value)} /></label>
                <label className="workspace-field"><span>Claimant Relation</span>
                  <input className="form-control" value={claimantRelation} onChange={(e) => setClaimantRelation(e.target.value)} /></label>
              </>
            )}
          </div>
          {reviewerRole === 'maker' && data.activePolicyVersionId && (
            <div className="workspace-row-actions">
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy || !accountId || Boolean(selectedAccount?.encumbered)}
                onClick={async () => {
                  const res = await runCommand({
                    command: 'quoteSettlement',
                    accountId,
                    requestKey: `settle-${Date.now().toString(36)}`,
                    settlementType,
                    requestedDate,
                    businessDate,
                    policyVersionId: data.activePolicyVersionId,
                    ...(claimantName.trim() ? { claimantName: claimantName.trim(), claimantRelation: claimantRelation.trim() || 'Nominee' } : {}),
                  }, { successMessage: d.approvalRecordedBadge });
                  if (res) setLastQuoted(res);
                }}
              >
                {d.quoteSettlementBtn}
              </button>
            </div>
          )}
          {lastQuoted && (
            <div className="dep-callout">
              <span>Quote #{String(lastQuoted.id ?? '')} · Net payable: {formatDepositInr(language, String(lastQuoted.netPayable ?? '0.00'))}</span>
            </div>
          )}
        </div>

        <div className="dep-card">
          <h3>Required Settlement Checks</h3>
          <div className="dep-kv-rows">
            <div className="dep-kv-row"><span>Principal posted</span><strong>{selectedAccount ? formatDepositInr(language, selectedAccount.postedPrincipal) : '—'}</strong></div>
            <div className="dep-kv-row"><span>Lien / encumbrance</span><StatusBadge status={selectedAccount?.encumbered ? 'BLOCKED' : 'APPROVED'} label={selectedAccount?.encumbered ? 'LIEN_ACTIVE' : 'CLEAR'} /></div>
            <div className="dep-kv-row"><span>Maturity date</span><strong>{selectedAccount?.maturityDate ?? '—'}</strong></div>
            <div className="dep-kv-row"><span>Maturity instruction</span><strong>{selectedAccount?.maturityInstruction ?? 'PAYOUT_TO_BANK'}</strong></div>
          </div>
        </div>
      </div>

      {/* Pending & Historical Settlements Table */}
      <div className="dep-card">
        <div className="dep-cardhead">
          <h3>{d.settlementsTitle} ({data.settlements.length})</h3>
          {debitLines.length > 0 && (
            <select className="form-control" value={selectedDebitLineId} onChange={(e) => setSelectedDebitLineId(e.target.value)} style={{ width: 'auto' }}>
              {debitLines.map((l) => (
                <option key={l.id} value={l.id}>{l.reference} · {l.amount}</option>
              ))}
            </select>
          )}
        </div>

        <div className="workspace-form-grid">
          <label className="workspace-field"><span>{d.renewDepositBtn} ({d.selectSchemeLabel})</span>
            <select className="form-control" value={renewProductCode} onChange={(e) => setRenewProductCode(e.target.value)}>
              {data.products.map((p) => (
                <option key={p.versionId} value={p.productCode}>{p.productCode}:{p.versionCode} ({p.kind})</option>
              ))}
            </select>
          </label>
          <label className="workspace-field"><span>{d.tenureLabel}</span>
            <input type="number" min={1} className="form-control" value={renewTenure} onChange={(e) => setRenewTenure(Number(e.target.value))} /></label>
        </div>

        <div className="nidhi-table-scroll">
          <table className="nidhi-table">
            <thead>
              <tr>
                <th>{d.depositAccountColLabel}</th>
                <th>Type</th>
                <th>{copy.opsValueDate}</th>
                <th className="nidhi-num">Principal</th>
                <th className="nidhi-num">Interest</th>
                <th className="nidhi-num">Net Payable</th>
                <th>{copy.statusLabel}</th>
                <th>{copy.customerActionsLabel}</th>
              </tr>
            </thead>
            <tbody>
              {data.settlements.map((s) => (
                <tr key={s.id}>
                  <td>{s.accountNumber}</td>
                  <td>{s.settlementType}</td>
                  <td>{s.requestedDate}</td>
                  <td className="nidhi-num">{formatDepositInr(language, s.fundedPrincipal)}</td>
                  <td className="nidhi-num">{formatDepositInr(language, s.grossEarnedInterest)}</td>
                  <td className="nidhi-num">{formatDepositInr(language, s.netPayable)}</td>
                  <td><StatusBadge status={s.status === 'PAID' || s.status === 'RENEWED' ? 'APPROVED' : 'PENDING'} label={s.status} /></td>
                  <td>
                    {reviewerRole === 'checker' && s.status === 'QUOTED' && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={busy}
                        onClick={() => void runCommand({
                          command: 'executeSettlement',
                          settlementId: s.id,
                          expectedQuoteHash: s.quoteHash,
                          businessDate,
                        }, { successMessage: d.approvalRecordedBadge })}
                      >
                        {copy.approveButton}
                      </button>
                    )}
                    {reviewerRole === 'checker' && s.status === 'PAYMENT_PENDING' && selectedDebitLineId && (
                      <div className="workspace-row-actions">
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={busy}
                          onClick={() => void runCommand({
                            command: 'settleMaturityPayout',
                            settlementId: s.id,
                            businessDate,
                            settlementLineId: selectedDebitLineId,
                          }, { successMessage: d.approvalRecordedBadge })}
                        >
                          {d.approveSettlementBtn}
                        </button>
                        {renewProductCode && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={busy}
                            onClick={() => void runCommand({
                              command: 'renewDeposit',
                              settlementId: s.id,
                              expectedQuoteHash: s.quoteHash,
                              businessDate,
                              newProductCode: renewProductCode,
                              tenureMonths: renewTenure,
                            }, { successMessage: d.approvalRecordedBadge })}
                          >
                            {d.renewDepositBtn}
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
