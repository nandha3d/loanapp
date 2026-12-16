'use client';

import { useEffect, useMemo, useState } from 'react';
import { StatusBadge } from '@/components/nidhi/ui';
import { NIDHI_CUSTOMER_PHASE3_API_PATH } from '@/lib/nidhi/edition';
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
  activeBranchId,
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
  activeBranchId?: string;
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
  const firstProduct =
    initialKind === 'FD' || initialKind === 'RD'
      ? (activeProducts[0] ?? null)
      : (activeProducts[0] ?? allActiveProducts[0] ?? null);

  const [step, setStep] = useState(0);
  const [requestKey] = useState(() => `dep-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`);
  const [memberId, setMemberId] = useState(initialMember ?? data.approvedMembers[0]?.id ?? '');
  const [productCode, setProductCode] = useState(firstProduct?.productCode ?? '');
  const [openedOn, setOpenedOn] = useState(businessDate);
  const [amount, setAmount] = useState(
    initialKind === 'RD' || firstProduct?.kind === 'RD' ? '1000.00' : '50000.00',
  );
  const [tenureMonths, setTenureMonths] = useState<number>(firstProduct?.minimumMonths ?? 12);
  const [paymentModePreference, setPaymentModePreference] = useState<'SANDBOX_BANK' | 'BRANCH_CASH'>('SANDBOX_BANK');
  const [maturityInstruction, setMaturityInstruction] = useState<'PAYOUT_TO_BANK' | 'RENEW_PRINCIPAL' | 'RENEW_PRINCIPAL_AND_INTEREST'>('PAYOUT_TO_BANK');
  const [accountHolder, setAccountHolder] = useState('');
  const [bankName, setBankName] = useState('Sandbox Co-op Bank');
  const [maskedAccountNo, setMaskedAccountNo] = useState('XXXX-4210');
  const [ifsc, setIfsc] = useState('SBIN0000001');
  const [disclosuresAccepted, setDisclosuresAccepted] = useState(false);
  const [quoteData, setQuoteData] = useState<ServerQuoteResult | null>(null);
  const [disclosureTplId, setDisclosureTplId] = useState<string | null>(null);
  const [disclosurePreview, setDisclosurePreview] = useState<{ renderedText: string; renderedDigest: string; templateLanguage: string } | null>(null);
  const [disclosureConsent, setDisclosureConsent] = useState<{ id: string; renderedDigest: string; quoteHash: string } | null>(null);
  const [disclosureNotice, setDisclosureNotice] = useState<string | null>(null);
  const [consentMethod, setConsentMethod] = useState<'IN_PERSON_SIGNED' | 'PORTAL_OTP' | 'BRANCH_WITNESSED'>('IN_PERSON_SIGNED');

  const selectedMember = data.approvedMembers.find((m) => m.id === memberId) ?? null;
  const selectedProduct = activeProducts.find((p) => p.productCode === productCode) ?? firstProduct;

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
      if (quoteData?.quoteHash !== q.quoteHash) {
        setDisclosureConsent(null);
        setDisclosurePreview(null);
        setDisclosuresAccepted(false);
      }
      setQuoteData(q);
      return q;
    }
    return null;
  }

  const normalizedAmount = Number.isFinite(Number(amount)) ? Number(amount).toFixed(2) : '';

  async function buildDraftPayload() {
    if (!selectedProduct) return null;
    let q = quoteData;
    if (
      !q ||
      q.productCode !== selectedProduct.productCode ||
      q.quote.openedOn !== openedOn ||
      q.quote.tenureMonths !== tenureMonths ||
      Number(q.quote.plannedPrincipal).toFixed(2) !== normalizedAmount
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
      ...(disclosureConsent?.quoteHash === q.quoteHash
        ? {
            disclosureAcceptanceId: disclosureConsent.id,
            disclosureDigest: disclosureConsent.renderedDigest,
          }
        : {}),
      nomineeScope: 'MEMBER' as const,
    };
  }

  useEffect(() => {
    if (step !== 4 || !activeBranchId || !selectedProduct || !quoteData || !memberId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${NIDHI_CUSTOMER_PHASE3_API_PATH}?branch=${encodeURIComponent(activeBranchId)}`, {
          headers: { 'x-branch-id': activeBranchId },
        });
        if (!res.ok) return;
        const overview = (await res.json()) as {
          disclosureTemplates?: Array<{ id: string; templateCode: string; depositKind: string; language: string; approvedAt: string | null }>;
        };
        const approved = (overview.disclosureTemplates ?? []).filter((t) => Boolean(t.approvedAt));
        const ref = selectedProduct.disclosureVersionRef;
        const langShort = language.slice(0, 2);
        const match =
          (ref ? approved.find((t) => t.templateCode === ref && t.language === langShort) : undefined) ??
          (ref ? approved.find((t) => t.templateCode === ref) : undefined) ??
          approved.find((t) => (t.depositKind === selectedProduct.kind || t.depositKind === 'ALL') && t.language === langShort) ??
          approved.find((t) => t.depositKind === selectedProduct.kind || t.depositKind === 'ALL') ??
          null;
        if (cancelled) return;
        if (!match) {
          setDisclosureTplId(null);
          setDisclosurePreview(null);
          return;
        }
        setDisclosureTplId(match.id);
        const prevRes = await fetch(NIDHI_CUSTOMER_PHASE3_API_PATH, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-branch-id': activeBranchId },
          body: JSON.stringify({
            branchId: activeBranchId,
            action: 'previewMemberDisclosureAcceptance',
            payload: {
              templateRevisionId: match.id,
              applicationKey: requestKey,
              memberProfileId: memberId,
              quoteHash: quoteData.quoteHash,
              language: (['en', 'ta', 'hi', 'te', 'kn', 'ml'].includes(langShort) ? langShort : 'en'),
              fallbackConfirmed: match.language !== langShort,
              consentMethod,
              principalAmount: Number(quoteData.quote.plannedPrincipal).toFixed(2),
              annualRatePct: quoteData.quote.annualRate,
              tenureMonths: quoteData.quote.tenureMonths,
              openedOn: quoteData.quote.openedOn,
              maturityDate: quoteData.quote.maturityDate,
              grossInterest: Number(quoteData.quote.grossInterest).toFixed(2),
              productCode: quoteData.productCode,
              versionCode: quoteData.versionCode,
            },
          }),
        });
        if (!prevRes.ok || cancelled) return;
        const prevJson = (await prevRes.json()) as {
          result?: { renderedText: string; renderedDigest: string; templateLanguage: string };
        };
        if (prevJson.result && !cancelled) {
          setDisclosurePreview(prevJson.result);
        }
      } catch {
        // Non-blocking fallback when no Phase 3 template applies
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [step, activeBranchId, selectedProduct, quoteData, memberId, language, requestKey, consentMethod]);

  async function handleRecordDisclosureConsent() {
    if (!activeBranchId || !disclosureTplId || !quoteData) return;
    setDisclosureNotice(null);
    const langShort = ['en', 'ta', 'hi', 'te', 'kn', 'ml'].includes(language.slice(0, 2)) ? language.slice(0, 2) : 'en';
    const res = await fetch(NIDHI_CUSTOMER_PHASE3_API_PATH, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-branch-id': activeBranchId },
      body: JSON.stringify({
        branchId: activeBranchId,
        action: 'recordMemberDisclosureAcceptance',
        payload: {
          templateRevisionId: disclosureTplId,
          applicationKey: requestKey,
          memberProfileId: memberId,
          quoteHash: quoteData.quoteHash,
          language: langShort,
          fallbackConfirmed: disclosurePreview ? disclosurePreview.templateLanguage !== langShort : true,
          consentMethod,
          principalAmount: Number(quoteData.quote.plannedPrincipal).toFixed(2),
          annualRatePct: quoteData.quote.annualRate,
          tenureMonths: quoteData.quote.tenureMonths,
          openedOn: quoteData.quote.openedOn,
          maturityDate: quoteData.quote.maturityDate,
          grossInterest: Number(quoteData.quote.grossInterest).toFixed(2),
          productCode: quoteData.productCode,
          versionCode: quoteData.versionCode,
        },
      }),
    });
    const body = (await res.json()) as { result?: { id: string; renderedDigest: string }; error?: string };
    if (!res.ok || !body.result) {
      setDisclosureNotice(body.error ?? copy.readError);
      return;
    }
    setDisclosureConsent({
      id: body.result.id,
      renderedDigest: body.result.renderedDigest,
      quoteHash: quoteData.quoteHash,
    });
    setDisclosuresAccepted(true);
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
                    const next = activeProducts.find((p) => p.productCode === e.target.value);
                    setProductCode(e.target.value);
                    setQuoteData(null);
                    if (next) {
                      setAmount(next.kind === 'RD' ? '1000.00' : '50000.00');
                      setTenureMonths(next.allowedTenures?.[0] ?? next.minimumMonths);
                    }
                  }}
                >
                  {activeProducts.map((p) => (
                    <option key={p.versionId} value={p.productCode}>
                      {p.kind} · {p.name} ({p.productCode}:{p.versionCode}) — {p.payoutFrequency}
                    </option>
                  ))}
                </select>
              </label>
              {activeProducts.length === 0 && (
                <div className="dep-callout dep-callout--warning">
                  <span>{d.depNoActiveSchemeKindNotice}</span>
                </div>
              )}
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
              {disclosurePreview && (
                <div className="dep-card" style={{ padding: '0.85rem' }}>
                  <div className="dep-cardhead">
                    <strong>{copy.ph3AcceptanceEvidenceTitle}</strong>
                    <StatusBadge
                      status={disclosureConsent?.quoteHash === quoteData?.quoteHash ? 'APPROVED' : 'PENDING'}
                      label={disclosureConsent?.quoteHash === quoteData?.quoteHash ? d.readyBadge : copy.policyPending}
                    />
                  </div>
                  <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: '0.85rem', margin: '0.5rem 0' }} data-testid="wizard-disclosure-preview">
                    {disclosurePreview.renderedText}
                  </pre>
                  <div className="workspace-form-grid">
                    <label className="workspace-field">
                      <span>{copy.ph3DocLibraryTitle}</span>
                      <select className="form-control" value={consentMethod} onChange={(e) => setConsentMethod(e.target.value as 'IN_PERSON_SIGNED' | 'PORTAL_OTP' | 'BRANCH_WITNESSED')}>
                        <option value="IN_PERSON_SIGNED">IN_PERSON_SIGNED</option>
                        <option value="PORTAL_OTP">PORTAL_OTP</option>
                        <option value="BRANCH_WITNESSED">BRANCH_WITNESSED</option>
                      </select>
                    </label>
                  </div>
                  <div className="workspace-row-actions">
                    <button
                      type="button"
                      className="btn btn-secondary"
                      data-testid="record-disclosure-consent-btn"
                      disabled={busy || !quoteData || !disclosureTplId}
                      onClick={() => void handleRecordDisclosureConsent()}
                    >
                      {d.readyBadge}: {disclosurePreview.renderedDigest.slice(0, 12)}...
                    </button>
                  </div>
                  {disclosureNotice && <p className="workspace-muted">{disclosureNotice}</p>}
                </div>
              )}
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
                  disabled={
                    busy ||
                    !memberEligible ||
                    !disclosuresAccepted ||
                    (Boolean(selectedProduct?.disclosureVersionRef && disclosureTplId) &&
                      disclosureConsent?.quoteHash !== quoteData?.quoteHash)
                  }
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
