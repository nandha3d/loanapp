'use client';

import { useState, type FormEvent } from 'react';
import { InlineNotice } from '@/components/nidhi/ui';
import type { en } from '@/i18n/en';
import type { CollateralCustodyRecord } from '@/lib/nidhi/collateralCustody';

type LifecycleApprovalRow = {
  id: string;
  entityType: string;
  entityId: string;
  requestedById: string;
  reviewNote: string;
  createdAt: string;
};

type LendingLoanRow = {
  id: string;
  loanId: string;
  loanCode: string;
  memberNumber: string;
  memberName: string;
  collateralClass: string;
  principal: string;
  outstandingPrincipal: string;
  status: string;
};

type Props = {
  copy: typeof en.nidhi;
  reviewerRole: 'maker' | 'checker' | null;
  ready: boolean;
  businessDate: string;
  approvedMembers: { id: string; customerId: string; memberNumber: string; name: string }[];
  loans: LendingLoanRow[];
  custodyRecords: CollateralCustodyRecord[];
  pendingApprovals: LifecycleApprovalRow[];
  runCommand: (payload: Record<string, unknown>, onSuccessMessage?: string) => Promise<Record<string, unknown> | null>;
};

export default function CustomerCollateralCustodyPanel({
  copy,
  reviewerRole,
  ready,
  businessDate,
  approvedMembers,
  loans,
  custodyRecords,
  pendingApprovals,
  runCommand,
}: Props) {
  const [quotePreview, setQuotePreview] = useState<string | null>(null);
  const [quoteHash, setQuoteHash] = useState<string>('');
  const [foreclosureLoanId, setForeclosureLoanId] = useState<string>('');

  async function handleGoldIntake(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const manualOverride = String(fd.get('manualOverridePct') ?? '').trim();
    const overrideEvidence = String(fd.get('overrideEvidenceHash') ?? '').trim();
    await runCommand(
      {
        command: 'intakeGoldCollateral',
        customerId: String(fd.get('customerId') ?? ''),
        metalType: String(fd.get('metalType') ?? 'GOLD'),
        packetBarcode: String(fd.get('packetBarcode') ?? '').trim(),
        grossWeightGrams: String(fd.get('grossWeightGrams') ?? '').trim(),
        netWeightGrams: String(fd.get('netWeightGrams') ?? '').trim(),
        purityKarat: Number(fd.get('purityKarat') ?? 22),
        marketRatePerGram: String(fd.get('marketRatePerGram') ?? '').trim(),
        rateSource: String(fd.get('rateSource') ?? 'IBJA_DAILY').trim(),
        ...(manualOverride ? { manualOverridePct: manualOverride } : {}),
        ...(overrideEvidence ? { overrideEvidenceHash: overrideEvidence } : {}),
        vaultLocation: String(fd.get('vaultLocation') ?? '').trim(),
        itemSummary: String(fd.get('itemSummary') ?? '').trim(),
      },
      copy.collateralAppraisalTitle,
    );
  }

  async function handlePropertyIntake(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    await runCommand(
      {
        command: 'intakePropertyCollateral',
        customerId: String(fd.get('customerId') ?? ''),
        packetBarcode: String(fd.get('packetBarcode') ?? '').trim(),
        propertyType: String(fd.get('propertyType') ?? 'RESIDENTIAL'),
        titleNumber: String(fd.get('titleNumber') ?? '').trim(),
        address: String(fd.get('address') ?? '').trim(),
        ownerName: String(fd.get('ownerName') ?? '').trim(),
        valuationAmount: String(fd.get('valuationAmount') ?? '').trim(),
        valuationDate: String(fd.get('valuationDate') ?? businessDate),
        encumbranceClear: fd.get('encumbranceClear') === 'on',
        vaultLocation: String(fd.get('vaultLocation') ?? '').trim(),
        evidenceHash: String(fd.get('evidenceHash') ?? '').trim(),
      },
      copy.collateralAppraisalTitle,
    );
  }

  async function handleForeclosureQuote(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const loanId = String(fd.get('loanId') ?? '');
    const res = await runCommand({
      command: 'quoteForeclosure',
      loanId,
      asOfDate: String(fd.get('asOfDate') ?? businessDate),
      accruedInterest: String(fd.get('accruedInterest') ?? '0.00').trim(),
      permittedCharges: String(fd.get('permittedCharges') ?? '0.00').trim(),
    });
    if (res && typeof res.totalPayable === 'string' && typeof res.quoteHash === 'string') {
      setForeclosureLoanId(loanId);
      setQuoteHash(res.quoteHash);
      setQuotePreview(`${res.loanCode}: INR ${res.totalPayable} (hash ${res.quoteHash.slice(0, 12)}…)`);
    }
  }

  return (
    <div className="workspace-stack">
      <section className="card workspace-panel">
        <div className="card-header">
          <h3>{copy.collateralAppraisalTitle}</h3>
        </div>
        {reviewerRole === 'maker' && approvedMembers.length > 0 && (
          <div className="workspace-stack">
            <form className="workspace-form-grid" onSubmit={handleGoldIntake}>
              <label className="workspace-field">
                <span>{copy.members}</span>
                <select name="customerId" className="form-control" required>
                  {approvedMembers.map((m) => (
                    <option key={m.customerId} value={m.customerId}>
                      {m.memberNumber} — {m.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.collateralClass}</span>
                <select name="metalType" className="form-control" defaultValue="GOLD">
                  <option value="GOLD">GOLD</option>
                  <option value="SILVER">SILVER</option>
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.packetBarcodeLabel}</span>
                <input name="packetBarcode" className="form-control" required placeholder="PKT-GOLD-001" />
              </label>
              <label className="workspace-field">
                <span>{copy.vaultLocationLabel}</span>
                <input name="vaultLocation" className="form-control" required placeholder="VAULT-A-RACK-01" />
              </label>
              <label className="workspace-field">
                <span>Gross (g)</span>
                <input name="grossWeightGrams" className="form-control" required defaultValue="22.50" />
              </label>
              <label className="workspace-field">
                <span>Net (g)</span>
                <input name="netWeightGrams" className="form-control" required defaultValue="20.00" />
              </label>
              <label className="workspace-field">
                <span>Purity (K)</span>
                <input name="purityKarat" type="number" min={1} max={24} className="form-control" required defaultValue={22} />
              </label>
              <label className="workspace-field">
                <span>Rate / g</span>
                <input name="marketRatePerGram" className="form-control" required defaultValue="6500.00" />
              </label>
              <label className="workspace-field">
                <span>Rate Source</span>
                <input name="rateSource" className="form-control" required defaultValue="IBJA_DAILY" />
              </label>
              <label className="workspace-field">
                <span>Item Summary</span>
                <input name="itemSummary" className="form-control" required defaultValue="22K Gold Bangles (2 pcs)" />
              </label>
              <button type="submit" className="btn btn-primary" disabled={!ready}>
                {copy.collateralAppraisalTitle}
              </button>
            </form>

            <form className="workspace-form-grid" onSubmit={handlePropertyIntake}>
              <label className="workspace-field">
                <span>{copy.members}</span>
                <select name="customerId" className="form-control" required>
                  {approvedMembers.map((m) => (
                    <option key={m.customerId} value={m.customerId}>
                      {m.memberNumber} — {m.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.packetBarcodeLabel}</span>
                <input name="packetBarcode" className="form-control" required placeholder="PKT-PROP-001" />
              </label>
              <label className="workspace-field">
                <span>Property Type</span>
                <select name="propertyType" className="form-control" defaultValue="RESIDENTIAL">
                  <option value="RESIDENTIAL">RESIDENTIAL</option>
                  <option value="COMMERCIAL">COMMERCIAL</option>
                  <option value="LAND">LAND</option>
                </select>
              </label>
              <label className="workspace-field">
                <span>Title Number</span>
                <input name="titleNumber" className="form-control" required placeholder="DOC-2026-001" />
              </label>
              <label className="workspace-field">
                <span>Owner</span>
                <input name="ownerName" className="form-control" required placeholder="Member Legal Name" />
              </label>
              <label className="workspace-field">
                <span>Address</span>
                <input name="address" className="form-control" required placeholder="Plot 12, Anna Nagar" />
              </label>
              <label className="workspace-field">
                <span>Valuation</span>
                <input name="valuationAmount" className="form-control" required defaultValue="1500000.00" />
              </label>
              <label className="workspace-field">
                <span>{copy.vaultLocationLabel}</span>
                <input name="vaultLocation" className="form-control" required defaultValue="DOC-SAFE-01" />
              </label>
              <label className="workspace-field">
                <span>Evidence Hash</span>
                <input
                  name="evidenceHash"
                  className="form-control"
                  required
                  defaultValue="sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
                />
              </label>
              <label className="workspace-field">
                <span>Encumbrance Clear</span>
                <input name="encumbranceClear" type="checkbox" defaultChecked />
              </label>
              <button type="submit" className="btn btn-secondary" disabled={!ready}>
                {copy.collateralAppraisalTitle} (Property)
              </button>
            </form>
          </div>
        )}

        <div className="table-container workspace-subtable">
          <table className="table">
            <thead>
              <tr>
                <th>{copy.packetBarcodeLabel}</th>
                <th>{copy.collateralClass}</th>
                <th>{copy.vaultLocationLabel}</th>
                <th>Valuation</th>
                <th>Status</th>
                <th>{copy.uiActions}</th>
              </tr>
            </thead>
            <tbody>
              {custodyRecords.length === 0 ? (
                <tr><td colSpan={6}>{copy.noMembers}</td></tr>
              ) : custodyRecords.map((rec) => (
                <tr key={rec.barcode}>
                  <td><code>{rec.barcode}</code></td>
                  <td>{rec.metalType ?? rec.collateralClass}</td>
                  <td>{rec.vaultLocation}</td>
                  <td>{rec.marketValue} (Max {rec.maxLoanable})</td>
                  <td>{rec.status}{rec.coverageBreach ? ' • LTV BREACH' : ''}</td>
                  <td>
                    {reviewerRole === 'checker' && !rec.custodyVerified && (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        disabled={!ready}
                        onClick={() => runCommand({ command: 'acceptDualCustody', barcode: rec.barcode }, copy.dualCustodyVerifyAction)}
                      >
                        {copy.dualCustodyVerifyAction}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card workspace-panel">
        <div className="card-header">
          <h3>{copy.foreclosureQuoteAction} &amp; {copy.loanWriteOffAction}</h3>
        </div>
        {quotePreview && <InlineNotice tone="success" message={quotePreview} />}
        {loans.length > 0 && reviewerRole && (
          <form className="workspace-form-grid" onSubmit={handleForeclosureQuote}>
            <label className="workspace-field">
              <span>Loan</span>
              <select name="loanId" className="form-control" required>
                {loans.map((l) => (
                  <option key={l.loanId} value={l.loanId}>
                    {l.loanCode} — {l.memberName} ({l.outstandingPrincipal})
                  </option>
                ))}
              </select>
            </label>
            <label className="workspace-field">
              <span>As Of Date</span>
              <input name="asOfDate" type="date" className="form-control" defaultValue={businessDate} required />
            </label>
            <label className="workspace-field">
              <span>Accrued Interest</span>
              <input name="accruedInterest" className="form-control" defaultValue="0.00" />
            </label>
            <label className="workspace-field">
              <span>Permitted Charges</span>
              <input name="permittedCharges" className="form-control" defaultValue="0.00" />
            </label>
            <button type="submit" className="btn btn-secondary" disabled={!ready}>
              {copy.foreclosureQuoteAction}
            </button>
            {reviewerRole === 'checker' && quoteHash && foreclosureLoanId && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={!ready}
                onClick={() =>
                  runCommand(
                    {
                      command: 'executeForeclosure',
                      loanId: foreclosureLoanId,
                      asOfDate: businessDate,
                      accruedInterest: '0.00',
                      permittedCharges: '0.00',
                      quoteHash,
                      paymentMode: 'BANK_TRANSFER',
                    },
                    copy.executeForeclosureAction,
                  )
                }
              >
                {copy.executeForeclosureAction}
              </button>
            )}
          </form>
        )}

        {pendingApprovals.length > 0 && (
          <div className="table-container workspace-subtable">
            <table className="table">
              <thead>
                <tr>
                  <th>Entity</th>
                  <th>Ref</th>
                  <th>Note</th>
                  <th>{copy.uiActions}</th>
                </tr>
              </thead>
              <tbody>
                {pendingApprovals.map((app) => {
                  const approveCmd =
                    app.entityType === 'nidhi_collateral_release'
                      ? 'approveCollateralRelease'
                      : app.entityType === 'nidhi_collateral_disposal'
                        ? 'approveCollateralDisposal'
                        : app.entityType === 'nidhi_loan_write_off'
                          ? 'approveWriteOff'
                          : null;
                  return (
                    <tr key={app.id}>
                      <td>{app.entityType}</td>
                      <td><code>{app.entityId}</code></td>
                      <td>{app.reviewNote.slice(0, 80)}</td>
                      <td>
                        {reviewerRole === 'checker' && approveCmd && (
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            disabled={!ready}
                            onClick={() => runCommand({ command: approveCmd, approvalId: app.id }, approveCmd)}
                          >
                            {copy.approveButton}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
