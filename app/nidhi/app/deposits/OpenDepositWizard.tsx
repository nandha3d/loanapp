'use client';

import { useMemo, useState } from 'react';
import { StatusBadge } from '@/components/nidhi/ui';
import {
  formatDepositInr,
  type DepositCommandRunner,
  type DepositCopy,
  type DepositsWorkspaceData,
} from './depositTypes';

type ServerQuoteResult = {
  productCode: string;
  name: string;
  kind: 'FD' | 'RD';
  versionId: string;
  versionCode: string;
  payoutFrequency: string;
  calculation: string;
  expiresAt: string;
  quoteHash: string;
  quote: {
    openedOn: string;
    maturityDate: string;
    maturityPayoutDate?: string;
    tenureMonths: number;
    annualRate: string;
    plannedPrincipal: string;
    grossInterest: string;
    periodicInterest?: string;
    payouts?: Array<{ date: string; grossInterest: string }>;
  };
};

export default function OpenDepositWizard({
  copy,
  language,
  businessDate,
  reviewerRole,
  data,
  initialMember,
  initialKind,
  busy,
  runCommand,
  onCreatedAccount,
  onCancel,
}: {
  copy: DepositCopy;
  language: string;
  businessDate: string;
  reviewerRole: 'maker' | 'checker' | null;
  data: DepositsWorkspaceData;
  initialMember?: string;
  initialKind?: 'FD' | 'RD' | 'SAVINGS';
  busy: boolean;
  runCommand: DepositCommandRunner;
  onCreatedAccount: (accountId: string) => void;
  onCancel: () => void;
}) {
  const d = copy.dep;
  const activeProducts = useMemo(
    () =>
      data.products.filter((p) =>
        initialKind === 'FD' || initialKind === 'RD' ? p.kind === initialKind : true,
      ),
    [data.products, initialKind],
  );
  const allActiveProducts = data.products;
  const firstProduct = activeProducts[0] ?? allActiveProducts[0] ?? null;

  const [step, setStep] = useState(0);
  const [requestKey] = useState(() => `dep-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`);
  const [memberId, setMemberId] = useState(initialMember ?? data.approvedMembers[0]?.id ?? '');
  const [productCode, setProductCode] = useState(firstProduct?.productCode ?? '');
  const [openedOn, setOpenedOn] = useState(businessDate);
  const [amount, setAmount] = useState(firstProduct?.kind === 'RD' ? '1000.00' : '50000.00');
  const [tenureMonths, setTenureMonths] = useState<number>(firstProduct?.minimumMonths ?? 12);
  const [paymentModePreference, setPaymentModePreference] = useState<'SANDBOX_BANK' | 'BRANCH_CASH'>('SANDBOX_BANK');
  const [maturityInstruction, setMaturityInstruction] = useState<'PAYOUT_TO_BANK' | 'RENEW_PRINCIPAL' | 'RENEW_PRINCIPAL_AND_INTEREST'>('PAYOUT_TO_BANK');
  const [accountHolder, setAccountHolder] = useState('');
  const [bankName, setBankName] = useState('Sandbox Co-op Bank');
  const [maskedAccountNo, setMaskedAccountNo] = useState('XXXX-4210');
  const [ifsc, setIfsc] = useState('SBIN0000001');
  const [disclosuresAccepted, setDisclosuresAccepted] = useState(false);
  const [quoteData, setQuoteData] = useState<ServerQuoteResult | null>(null);

  const selectedMember = data.approvedMembers.find((m) => m.id === memberId) ?? null;
  const selectedProduct = allActiveProducts.find((p) => p.productCode === productCode) ?? firstProduct;

  const memberEligible = useMemo(() => {
    if (!selectedMember || !selectedProduct) return false;
    const minShares = selectedProduct.kind === 'FD'
      ? (selectedMember.minimumFdShares ?? 10)
      : (selectedMember.minimumRdShares ?? 1);
    return (
      Boolean(selectedMember.kycVerified) &&
      (selectedMember.netShareCount ?? 0) >= minShares &&
      (selectedMember.verifiedNomineesCount ?? 0) >= 1
    );
  }, [selectedMember, selectedProduct]);

  async function handleQuote(): Promise<ServerQuoteResult | null> {
    if (!selectedProduct) return null;
    const res = await runCommand(
      {
        command: 'quoteDeposit',
        productCode: selectedProduct.productCode,
        openedOn,
        tenureMonths,
        amount,
      },
      { silent: true },
    );
    if (res && typeof res.quoteHash === 'string') {
      const q = res as unknown as ServerQuoteResult;
      setQuoteData(q);
      return q;
    }
    return null;
  }

  async function buildDraftPayload() {
    if (!selectedProduct) return null;
    let q = quoteData;
    if (
      !q ||
      q.productCode !== selectedProduct.productCode ||
      q.quote.openedOn !== openedOn ||
      q.quote.tenureMonths !== tenureMonths
    ) {
      q = await handleQuote();
    }
    if (!q) return null;
    return {
      requestKey,
      memberId,
      productCode: selectedProduct.productCode,
      openedOn,
      amount,
      tenureMonths,
      quoteHash: q.quoteHash,
      payoutOption: q.payoutFrequency as 'MATURITY' | 'MONTHLY' | 'QUARTERLY' | 'ANNUALLY',
      paymentModePreference,
      maturityInstruction,
      payoutDestination: {
        ...(accountHolder.trim() ? { accountHolder: accountHolder.trim() } : { accountHolder: selectedMember?.name ?? 'Member' }),
        ...(bankName.trim() ? { bankName: bankName.trim() } : {}),
        ...(maskedAccountNo.trim() ? { maskedAccountNo: maskedAccountNo.trim() } : {}),
        ...(ifsc.trim() ? { ifsc: ifsc.trim() } : {}),
      },
      disclosuresAccepted,
      nomineeScope: 'MEMBER' as const,
    };
  }

  async function handleSaveDraft() {
    const draft = await buildDraftPayload();
    if (!draft) return;
    await runCommand({ command: 'saveDepositDraft', draft }, { successMessage: copy.dividendSaved });
  }

  async function handleSubmitApplication() {
    const draft = await buildDraftPayload();
    if (!draft) return;
    const res = await runCommand(
      { command: 'submitDepositApplication', draft },
      { successMessage: d.approvalRecordedBadge },
    );
    if (res && typeof res.id === 'string') {
      onCreatedAccount(res.id);
    }
  }

  const steps = [
    d.stepMember,
    d.stepScheme,
    d.stepTermsQuote,
    d.stepNominationPayout,
    d.stepReviewSubmit,
  ];

  if (reviewerRole !== 'maker') {
    return (
      <div className="dep-card">
        <h2>{d.openDepositWizardTitle}</h2>
        <p className="workspace-muted">{copy.customerMakerRequiredNote}</p>
        <div className="workspace-form-actions">
          <button type="button" className="btn btn-secondary" onClick={onCancel}>{d.backBtn}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="workspace-stack">
      <div className="dep-cardhead">
        <div>
          <div className="dep-eyebrow">{d.eyebrowOps}</div>
          <h2>{d.openDepositWizardTitle}</h2>
          <p className="workspace-cell-secondary">{d.openDepositWizardSub}</p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={onCancel}>{d.backBtn}</button>
      </div>

      <div className="dep-timeline" role="tablist" aria-label={d.openDepositWizardTitle}>
        {steps.map((label, idx) => (
          <button
            key={label}
            type="button"
            className={`dep-timeline-node${step === idx ? ' is-current' : ''}`}
            onClick={() => setStep(idx)}
          >
            <div><strong>{idx + 1}. {label}</strong></div>
            <small className="workspace-cell-secondary">
              {idx === 0 && (selectedMember ? `${selectedMember.memberNumber}` : '—')}
              {idx === 1 && (selectedProduct ? `${selectedProduct.productCode}` : '—')}
              {idx === 2 && (quoteData ? `${quoteData.quote.annualRate}%` : 'Quote')}
              {idx === 3 && `${selectedMember?.verifiedNomineesCount ?? 0} verified`}
              {idx === 4 && (disclosuresAccepted ? d.readyBadge : copy.policyPending)}
            </small>
          </button>
        ))}
      </div>

      <div className="dep-grid-2">
        <div className="dep-card">
          <div className="dep-cardhead">
            <h3>{steps[step]}</h3>
            <span className="workspace-cell-secondary">{step + 1} / {steps.length}</span>
          </div>

          {step === 0 && (
            <div className="workspace-stack">
              <label className="workspace-field">
                <span>{d.selectMemberLabel}</span>
                <select
                  className="form-control"
                  value={memberId}
                  onChange={(e) => setMemberId(e.target.value)}
                >
                  {data.approvedMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.memberNumber} — {m.name} ({m.netShareCount ?? 0} {d.sharesCountLabel})
                    </option>
                  ))}
                </select>
              </label>
              {selectedMember && (
                <div className="dep-kv-rows">
                  <div className="dep-kv-row">
                    <span>{d.kycLabel}</span>
                    <StatusBadge status={selectedMember.kycVerified ? 'APPROVED' : 'BLOCKED'} label={selectedMember.kycVerified ? d.readyBadge : copy.wp28CheckKycRequired} />
                  </div>
                  <div className="dep-kv-row">
                    <span>{copy.memberOnboarding.shares}</span>
                    <strong>{selectedMember.netShareCount ?? 0}</strong>
                  </div>
                  <div className="dep-kv-row">
                    <span>{copy.customerNomineesTitle}</span>
                    <StatusBadge
                      status={(selectedMember.verifiedNomineesCount ?? 0) > 0 ? 'APPROVED' : 'BLOCKED'}
                      label={`${selectedMember.verifiedNomineesCount ?? 0}`}
                    />
                  </div>
                </div>
              )}
              {!memberEligible && (
                <div className="dep-callout dep-callout--danger">
                  <span>{copy.statusBlockedLabel}</span>
                </div>
              )}
            </div>
          )}

          {step === 1 && (
            <div className="workspace-stack">
              <label className="workspace-field">
                <span>{d.selectSchemeLabel}</span>
                <select
                  className="form-control"
                  value={productCode}
                  onChange={(e) => {
                    const next = allActiveProducts.find((p) => p.productCode === e.target.value);
                    setProductCode(e.target.value);
                    setQuoteData(null);
                    if (next) {
                      setAmount(next.kind === 'RD' ? '1000.00' : '50000.00');
                      setTenureMonths(next.allowedTenures?.[0] ?? next.minimumMonths);
                    }
                  }}
                >
                  {allActiveProducts.map((p) => (
                    <option key={p.versionId} value={p.productCode}>
                      {p.kind} · {p.name} ({p.productCode}:{p.versionCode}) — {p.payoutFrequency}
                    </option>
                  ))}
                </select>
              </label>
              {selectedProduct && (
                <div className="dep-kv-rows">
                  <div className="dep-kv-row"><span>{d.schemeCodeLabel}</span><strong>{selectedProduct.productCode}:{selectedProduct.versionCode}</strong></div>
                  <div className="dep-kv-row"><span>{d.payoutFrequencyLabel}</span><strong>{selectedProduct.payoutFrequency}</strong></div>
                  <div className="dep-kv-row"><span>{d.allowedTenuresLabel}</span><strong>{selectedProduct.allowedTenures?.join(', ') || `${selectedProduct.minimumMonths}–${selectedProduct.maximumMonths}`}</strong></div>
                  <div className="dep-kv-row"><span>{d.amountLabel}</span><strong>{formatDepositInr(language, selectedProduct.minimumAmount)} – {formatDepositInr(language, selectedProduct.maximumAmount)}</strong></div>
                </div>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="workspace-stack">
              <div className="workspace-form-grid">
                <label className="workspace-field">
                  <span>{d.openingDateLabel}</span>
                  <input type="date" className="form-control" value={openedOn} onChange={(e) => { setOpenedOn(e.target.value); setQuoteData(null); }} />
                </label>
                <label className="workspace-field">
                  <span>{d.amountLabel}</span>
                  <input className="form-control" inputMode="decimal" value={amount} onChange={(e) => { setAmount(e.target.value); setQuoteData(null); }} />
                </label>
                <label className="workspace-field">
                  <span>{d.tenureLabel}</span>
                  {selectedProduct?.allowedTenures && selectedProduct.allowedTenures.length > 0 ? (
                    <select className="form-control" value={tenureMonths} onChange={(e) => { setTenureMonths(Number(e.target.value)); setQuoteData(null); }}>
                      {selectedProduct.allowedTenures.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="number"
                      min={selectedProduct?.minimumMonths ?? 1}
                      max={selectedProduct?.maximumMonths ?? 120}
                      className="form-control"
                      value={tenureMonths}
                      onChange={(e) => { setTenureMonths(Number(e.target.value)); setQuoteData(null); }}
                    />
                  )}
                </label>
              </div>
              <div className="workspace-row-actions">
                <button type="button" className="btn btn-primary" disabled={busy || !selectedProduct} onClick={() => void handleQuote()}>
                  {d.getServerQuoteBtn}
                </button>
                <button type="button" className="btn btn-secondary" disabled={busy || !quoteData} onClick={() => void handleSaveDraft()}>
                  {d.saveDraftBtn}
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="workspace-stack">
              <div className="workspace-form-grid">
                <label className="workspace-field">
                  <span>{d.paymentModeLabel}</span>
                  <select className="form-control" value={paymentModePreference} onChange={(e) => setPaymentModePreference(e.target.value as 'SANDBOX_BANK' | 'BRANCH_CASH')}>
                    <option value="SANDBOX_BANK">SANDBOX_BANK</option>
                    <option value="BRANCH_CASH">BRANCH_CASH</option>
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{d.maturityInstructionLabel}</span>
                  <select className="form-control" value={maturityInstruction} onChange={(e) => setMaturityInstruction(e.target.value as 'PAYOUT_TO_BANK' | 'RENEW_PRINCIPAL' | 'RENEW_PRINCIPAL_AND_INTEREST')}>
                    <option value="PAYOUT_TO_BANK">PAYOUT_TO_BANK</option>
                    <option value="RENEW_PRINCIPAL">RENEW_PRINCIPAL</option>
                    <option value="RENEW_PRINCIPAL_AND_INTEREST">RENEW_PRINCIPAL_AND_INTEREST</option>
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{d.payoutAccountBankLabel}</span>
                  <input className="form-control" value={bankName} onChange={(e) => setBankName(e.target.value)} />
                </label>
                <label className="workspace-field">
                  <span>{d.payoutAccountHolderLabel}</span>
                  <input className="form-control" value={accountHolder || selectedMember?.name || ''} onChange={(e) => setAccountHolder(e.target.value)} />
                </label>
                <label className="workspace-field">
                  <span>{d.payoutAccountNoLabel}</span>
                  <input className="form-control" value={maskedAccountNo} onChange={(e) => setMaskedAccountNo(e.target.value)} />
                </label>
                <label className="workspace-field">
                  <span>{d.payoutIfscLabel}</span>
                  <input className="form-control" value={ifsc} onChange={(e) => setIfsc(e.target.value)} />
                </label>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="workspace-stack">
              <label style={{ display: 'flex', gap: '0.6rem', alignItems: 'flex-start' }}>
                <input
                  type="checkbox"
                  checked={disclosuresAccepted}
                  onChange={(e) => setDisclosuresAccepted(e.target.checked)}
                  style={{ marginTop: '0.2rem' }}
                />
                <span>{d.disclosuresCheckboxLabel}</span>
              </label>
              <div className="workspace-row-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy || !memberEligible || !disclosuresAccepted}
                  onClick={() => void handleSubmitApplication()}
                >
                  {d.submitApplicationBtn}
                </button>
              </div>
            </div>
          )}

          <div className="workspace-row-actions" style={{ justifyContent: 'space-between', marginTop: '0.75rem' }}>
            <button type="button" className="btn btn-secondary" disabled={step === 0} onClick={() => setStep((s) => Math.max(0, s - 1))}>
              {d.backBtn}
            </button>
            {step < steps.length - 1 && (
              <button type="button" className="btn btn-primary" onClick={() => setStep((s) => Math.min(steps.length - 1, s + 1))}>
                {d.nextBtn}
              </button>
            )}
          </div>
        </div>

        <div className="dep-card">
          <div className="dep-cardhead">
            <h3>{d.serverQuoteTitle}</h3>
            <StatusBadge status={quoteData ? 'APPROVED' : 'PENDING'} label={quoteData ? d.readyBadge : copy.policyPending} />
          </div>
          {quoteData ? (
            <div className="dep-kv-rows">
              <div className="dep-kv-row"><span>{d.selectSchemeLabel}</span><strong>{quoteData.name} ({quoteData.productCode}:{quoteData.versionCode})</strong></div>
              <div className="dep-kv-row"><span>{d.annualRateShort}</span><strong>{quoteData.quote.annualRate}%</strong></div>
              <div className="dep-kv-row"><span>{copy.customerPostedPrincipalLabel}</span><strong>{formatDepositInr(language, quoteData.quote.plannedPrincipal)}</strong></div>
              <div className="dep-kv-row"><span>{copy.quoteInterestDue}</span><strong>{formatDepositInr(language, quoteData.quote.grossInterest)}</strong></div>
              <div className="dep-kv-row"><span>{d.maturityPayoutLabel}</span><strong>{formatDepositInr(language, (Number(quoteData.quote.plannedPrincipal) + (quoteData.payoutFrequency === 'MATURITY' ? Number(quoteData.quote.grossInterest) : 0)).toFixed(2))}</strong></div>
              <div className="dep-kv-row"><span>{d.maturityDateLabel}</span><strong>{quoteData.quote.maturityDate}</strong></div>
              {quoteData.quote.periodicInterest && (
                <div className="dep-kv-row"><span>{d.payoutFrequencyLabel} ({quoteData.payoutFrequency})</span><strong>{formatDepositInr(language, quoteData.quote.periodicInterest)}</strong></div>
              )}
              <div className="dep-kv-row"><span>{d.quoteValidUntilLabel}</span><strong>{quoteData.expiresAt}</strong></div>
              <div className="dep-kv-row"><span>{copy.approvalHash}</span><code>{quoteData.quoteHash.slice(0, 16)}...</code></div>
            </div>
          ) : (
            <p className="workspace-muted">{d.getServerQuoteBtn}</p>
          )}
        </div>
      </div>
    </div>
  );
}
