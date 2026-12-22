'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { ActionButton, DataTable, InlineNotice, ModalDialog, StatusBadge } from '@/components/nidhi/ui';
import { NIDHI_CUSTOMER_MEMBERS_PATH, NIDHI_CUSTOMER_SHARES_PATH } from '@/lib/nidhi/edition';
import type { Phase2Copy, Phase2OverviewData, Phase2PostFn } from './phase2Types';

type ShareTermsRow = Phase2OverviewData['sec07']['shareTerms'][number];

function withScope(base: string, scopeQuery: string): string {
  const params = new URLSearchParams(scopeQuery ? scopeQuery.replace(/^\?/, '') : '');
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

export default function Phase2Section07MembershipShares({
  copy,
  data,
  scopeQuery,
  busy,
  activeScreen,
  onSelectScreen,
  postPhase2,
}: {
  copy: Phase2Copy;
  data: Phase2OverviewData;
  scopeQuery: string;
  busy: boolean;
  activeScreen: string;
  onSelectScreen: (screen: string) => void;
  postPhase2: Phase2PostFn;
}) {
  const { actor, sec07, activePolicyVersion, businessDateIso } = data;
  const canMake = !actor.isReadOnlyViewer && (actor.reviewerRole === 'maker' || actor.isAdmin);
  const canCheck = !actor.isReadOnlyViewer && actor.reviewerRole === 'checker';

  const currentScreen = ['P2-S14', 'P2-S15', 'P2-S16', 'P2-S17', 'P2-S18'].includes(activeScreen)
    ? activeScreen
    : 'P2-S14';

  const [shareTermsDialogOpen, setShareTermsDialogOpen] = useState(false);
  const [capitalDialogOpen, setCapitalDialogOpen] = useState(false);
  const [addSharesDialogOpen, setAddSharesDialogOpen] = useState(false);

  const [nominal, setNominal] = useState('10.00');
  const [issueFee, setIssueFee] = useState('0.00');
  const [minAdm, setMinAdm] = useState('1');
  const [minFd, setMinFd] = useState('10');
  const [minRd, setMinRd] = useState('10');
  const [minSav, setMinSav] = useState('1');
  const [minAge, setMinAge] = useState('18');
  const [effFrom, setEffFrom] = useState(businessDateIso);
  const [effTo, setEffTo] = useState('');
  const [aoaRef, setAoaRef] = useState('AoA Clause 4(a) · Board Res 2026-12');
  const [remarks, setRemarks] = useState('Verified Rule 7/8 statutory floors & AoA terms');

  const [authShares, setAuthShares] = useState('100000');
  const [capEffFrom, setCapEffFrom] = useState(businessDateIso);
  const [capReason, setCapReason] = useState('Approved MOA authorized equity capital ceiling');

  const [reqMemberId, setReqMemberId] = useState(sec07.members[0]?.id ?? '');
  const [reqShareCount, setReqShareCount] = useState('10');

  function openShareTermsDialog(row?: ShareTermsRow) {
    if (row) {
      setNominal(row.nominalValue);
      setIssueFee(row.issueFeePerShare);
      setMinAdm(String(row.minimumAdmissionShares));
      setMinFd(String(row.minimumFdShares));
      setMinRd(String(row.minimumRdShares));
      setMinSav(String(row.minimumSavingsShares));
      setMinAge(String(row.minimumAge));
      setEffFrom(row.effectiveFrom ?? businessDateIso);
      setEffTo(row.effectiveTo ?? '');
      setAoaRef(row.aoaReference ?? 'AoA Clause 4(a) · Board Res 2026-12');
    } else {
      setNominal('10.00');
      setIssueFee('0.00');
      setMinAdm('1');
      setMinFd('10');
      setMinRd('10');
      setMinSav('1');
      setMinAge('18');
      setEffFrom(businessDateIso);
      setEffTo('');
      setAoaRef('AoA Clause 4(a) · Board Res 2026-12');
    }
    setShareTermsDialogOpen(true);
  }

  async function handleProposeShareTerms(e: FormEvent) {
    e.preventDefault();
    if (!activePolicyVersion) return;
    await postPhase2(
      {
        action: 'proposeShareTerms',
        policyVersionId: activePolicyVersion.id,
        nominalValue: nominal,
        issueFeePerShare: issueFee,
        minimumAdmissionShares: Number(minAdm),
        minimumFdShares: Number(minFd),
        minimumRdShares: Number(minRd),
        minimumSavingsShares: Number(minSav),
        minimumAge: Number(minAge),
        sharePaymentCondition: Number(minAdm) > 0 ? 'FULLY_PAID_BANK_SETTLED' : 'NONE_AT_ADMISSION',
        effectiveFrom: effFrom,
        ...(effTo ? { effectiveTo: effTo } : {}),
        aoaReference: aoaRef,
        changeSummary: `Nominal ₹${nominal}, Admission ${minAdm}, FD ${minFd}, RD ${minRd}`,
      },
      () => setShareTermsDialogOpen(false),
    );
  }

  return (
    <div className="ph1-section-shell" data-testid="phase2-section-07">
      <div className="ph1-section-bar">
        <h2>{copy.ph2Sec07Title}</h2>
        <div className="ph1-subtabs" role="tablist">
          {[
            ['P2-S14', copy.ph2ScreenS14],
            ['P2-S15', copy.ph2ScreenS15],
            ['P2-S16', copy.ph2ScreenS16],
            ['P2-S17', copy.ph2ScreenS17],
            ['P2-S18', copy.ph2ScreenS18],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={currentScreen === id}
              className={`ph1-subtab ${currentScreen === id ? 'is-active' : ''}`}
              onClick={() => onSelectScreen(id)}
            >
              <span className="sr-only">{`${id} `}</span>
              {label}
            </button>
          ))}
        </div>
      </div>

      {actor.isReadOnlyViewer && <InlineNotice tone="info" message={copy.ph2ReadOnlyNotice} />}

      {currentScreen === 'P2-S14' && (
        <section className="card workspace-panel" data-testid="screen-p2-s14">
          <div className="card-header">
            <h3>{copy.ph2ScreenS14}</h3>
            <div className="ph1-action-row">
              {canMake && (
                <ActionButton type="button" variant="primary-pill" size="sm" icon="add" disabled={busy || !activePolicyVersion} onClick={() => openShareTermsDialog()}>
                  {copy.ph2ProposeShareTermsBtn}
                </ActionButton>
              )}
              <Link href={withScope(NIDHI_CUSTOMER_SHARES_PATH, scopeQuery)} className="btn btn-secondary btn-sm">{copy.ph2OpenCanonicalWorkspace}</Link>
            </div>
          </div>
          <div className="ph1-mini-grid">
            <div className="ph1-subpanel"><strong>Statutory Minimum Layer (Nidhi Rules 7 &amp; 8):</strong> Nominal &ge; &#8377;10.00, Issue Charge &#8377;0.00, Min Age &ge; 18, FD &ge; 10 shares, RD/Savings &ge; 1 share.</div>
            <div className="ph1-subpanel"><strong>Active Effective Policy:</strong> {sec07.effectiveShareTermsId ? 'Active Revision Linked' : 'None effective on business date'}</div>
          </div>
          <DataTable
            copy={copy}
            columns={[
              { key: 'rev', label: 'Revision', render: (t) => `Rev ${t.revisionNumber} (₹${t.nominalValue})` },
              { key: 'req', label: 'Adm / FD / RD / Sav', render: (t) => `${t.minimumAdmissionShares} / ${t.minimumFdShares} / ${t.minimumRdShares} / ${t.minimumSavingsShares} (Age >= ${t.minimumAge})` },
              { key: 'eff', label: 'Effective', render: (t) => `${t.effectiveFrom ?? '-'}${t.effectiveTo ? ` .. ${t.effectiveTo}` : ''}` },
              { key: 'st', label: 'Status', render: (t) => <StatusBadge status={t.approvedAt ? (t.id === sec07.effectiveShareTermsId ? 'EFFECTIVE' : 'APPROVED') : t.lastEventAction === 'RETURNED' ? 'RETURNED' : 'PENDING_REVIEW'} /> },
              {
                key: 'act',
                label: copy.customerActionsCol,
                render: (t) => canMake ? (
                  <button type="button" className="btn btn-secondary btn-sm" disabled={busy || !activePolicyVersion} onClick={() => openShareTermsDialog(t)}>
                    {copy.uiReviseAction}
                  </button>
                ) : '—',
              },
            ]}
            rows={sec07.shareTerms}
            rowKey={(t) => t.id}
            emptyTitle="No share policy versions"
            emptyDescription="Propose membership & share policy terms using the button above."
          />
        </section>
      )}

      {currentScreen === 'P2-S15' && (
        <section className="card workspace-panel" data-testid="screen-p2-s15">
          <div className="card-header">
            <h3>{copy.ph2ScreenS15}</h3>
            {canMake && (
              <ActionButton type="button" variant="primary-pill" size="sm" icon="add" disabled={busy} onClick={() => setCapitalDialogOpen(true)}>
                {copy.ph2ProposeCapitalBtn}
              </ActionButton>
            )}
          </div>
          <div className="ph1-mini-grid">
            <div className="ph1-subpanel"><strong>Authorized Equity Shares:</strong> {sec07.capital.authorizedShares ?? 'Unset'}</div>
            <div className="ph1-subpanel"><strong>Issued + Reserved:</strong> {sec07.capital.issuedShares} + {sec07.capital.reservedShares} · <strong>Headroom:</strong> {sec07.capital.headroomShares ?? 'N/A'}</div>
          </div>
          <DataTable
            copy={copy}
            columns={[
              { key: 'amt', label: 'Proposed Shares', render: (a) => a.amount },
              { key: 'st', label: 'Status', render: (a) => <StatusBadge status={a.status.toUpperCase()} /> },
              {
                key: 'act',
                label: copy.customerActionsCol,
                render: (a) => (
                  <div className="ph1-action-row">
                    {canMake && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={busy}
                        onClick={() => {
                          setAuthShares(a.amount);
                          setCapitalDialogOpen(true);
                        }}
                      >
                        {copy.uiReviseAction}
                      </button>
                    )}
                    {canCheck && a.status === 'pending' && (
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => postPhase2({ action: 'approveCapitalCeiling', approvalId: a.id })}>{copy.approveButton}</button>
                    )}
                    {!canMake && !(canCheck && a.status === 'pending') && '—'}
                  </div>
                ),
              },
            ]}
            rows={sec07.capital.approvals}
            rowKey={(a) => a.id}
            emptyTitle="No capital revisions"
            emptyDescription="Propose authorized share capital ceiling using the button above."
          />
        </section>
      )}

      {currentScreen === 'P2-S16' && (
        <section className="card workspace-panel" data-testid="screen-p2-s16">
          <div className="card-header">
            <h3>{copy.ph2ScreenS16}</h3>
            {canMake && (
              <ActionButton type="button" variant="primary-pill" size="sm" icon="add" disabled={busy || !activePolicyVersion} onClick={() => openShareTermsDialog()}>
                {copy.ph2ProposeShareTermsBtn}
              </ActionButton>
            )}
          </div>
          {canCheck && (
            <label>{copy.ph1ReviewNotesLabel}<input className="form-control" value={remarks} onChange={(e) => setRemarks(e.target.value)} /></label>
          )}
          <DataTable
            copy={copy}
            columns={[
              { key: 'rev', label: 'Revision', render: (t) => `Rev ${t.revisionNumber} (₹${t.nominalValue})` },
              { key: 'req', label: 'Adm / FD / RD / Sav', render: (t) => `${t.minimumAdmissionShares} / ${t.minimumFdShares} / ${t.minimumRdShares} / ${t.minimumSavingsShares} (Age >= ${t.minimumAge})` },
              { key: 'eff', label: 'Effective', render: (t) => `${t.effectiveFrom ?? '-'}${t.effectiveTo ? ` .. ${t.effectiveTo}` : ''}` },
              { key: 'st', label: 'Status', render: (t) => <StatusBadge status={t.approvedAt ? (t.id === sec07.effectiveShareTermsId ? 'EFFECTIVE' : 'APPROVED') : t.lastEventAction === 'RETURNED' ? 'RETURNED' : 'PENDING_REVIEW'} /> },
              {
                key: 'act',
                label: copy.customerActionsCol,
                render: (t) => (
                  <div className="ph1-action-row">
                    {canMake && (
                      <button type="button" className="btn btn-secondary btn-sm" disabled={busy || !activePolicyVersion} onClick={() => openShareTermsDialog(t)}>
                        {copy.uiReviseAction}
                      </button>
                    )}
                    {canCheck && !t.approvedAt && t.lastEventAction !== 'RETURNED' && (
                      <>
                        <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => postPhase2({ action: 'approveShareTerms', termsId: t.id, remarks })}>{copy.approveButton}</button>
                        <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => postPhase2({ action: 'returnShareTerms', termsId: t.id, remarks })}>{copy.ph1ReturnBtn}</button>
                      </>
                    )}
                    {!canMake && !(canCheck && !t.approvedAt && t.lastEventAction !== 'RETURNED') && '—'}
                  </div>
                ),
              },
            ]}
            rows={sec07.shareTerms}
            rowKey={(t) => t.id}
            emptyTitle="No share policy versions"
            emptyDescription="Propose membership & share policy terms using the button above."
          />
        </section>
      )}

      {currentScreen === 'P2-S17' && (
        <section className="card workspace-panel" data-testid="screen-p2-s17">
          <div className="card-header">
            <h3>{copy.ph2ScreenS17}</h3>
            <Link href={withScope(NIDHI_CUSTOMER_MEMBERS_PATH, scopeQuery)} className="btn btn-secondary btn-sm">{copy.ph2OpenCanonicalWorkspace}</Link>
          </div>
          <DataTable
            copy={copy}
            columns={[
              { key: 'id', label: 'Onboarding Case ID', render: (o) => <code>{o.id}</code> },
              { key: 'k', label: 'Kind', render: (o) => o.kind },
              { key: 's', label: 'Stage', render: (o) => <StatusBadge status={o.stage} /> },
              { key: 'm', label: 'Linked Member', render: (o) => o.memberId ?? 'Pending Activation' },
            ]}
            rows={sec07.onboardingCases}
            rowKey={(o) => o.id}
            emptyTitle="No onboarding cases"
            emptyDescription="Guided member applicants load effective policy terms automatically."
          />
        </section>
      )}

      {currentScreen === 'P2-S18' && (
        <section className="card workspace-panel" data-testid="screen-p2-s18">
          <div className="card-header">
            <h3>{copy.ph2ScreenS18}</h3>
            <div className="ph1-action-row">
              {canMake && sec07.members.length > 0 && (
                <ActionButton type="button" variant="primary-pill" size="sm" icon="add" disabled={busy} onClick={() => setAddSharesDialogOpen(true)}>
                  Request Additional Shares
                </ActionButton>
              )}
              <Link href={withScope(NIDHI_CUSTOMER_SHARES_PATH, scopeQuery)} className="btn btn-secondary btn-sm">{copy.ph2OpenCanonicalWorkspace}</Link>
            </div>
          </div>
          <DataTable
            copy={copy}
            columns={[
              { key: 'mem', label: 'Member', render: (m) => `${m.name} (${m.memberNumber})` },
              { key: 'sh', label: 'Allotted Shares', render: (m) => `${m.shareCount} shares (₹${m.shareCount * 10})` },
              { key: 'nom', label: 'Verified Nominees', render: (m) => `${m.verifiedNomineeCount} / ${m.totalNominees}` },
              { key: 'cert', label: 'Certificates', render: (m) => m.certificates.map((c) => `${c.certificateNumber} (${c.status})`).join(', ') || 'None' },
              { key: 'st', label: 'Status', render: (m) => <StatusBadge status={m.membershipStatus.toUpperCase()} /> },
            ]}
            rows={sec07.members}
            rowKey={(m) => m.id}
            emptyTitle="No members"
            emptyDescription="Complete guided member admission in Members & KYC."
          />
        </section>
      )}

      {/* Share Terms Modal */}
      <ModalDialog
        open={shareTermsDialogOpen}
        onClose={() => setShareTermsDialogOpen(false)}
        variant="standard"
        size="lg"
        icon="card_membership"
        title={copy.ph2ProposeShareTermsBtn}
        closeLabel={copy.uiCancelBtn}
        footer={(
          <div className="nidhi-setup-wizard-nav">
            <ActionButton type="button" variant="ghost" size="sm" onClick={() => setShareTermsDialogOpen(false)}>{copy.uiCancelBtn}</ActionButton>
            <ActionButton type="submit" form="p2-share-terms-form" variant="primary-pill" size="sm" icon="send" disabled={busy || !activePolicyVersion}>{copy.ph2ProposeShareTermsBtn}</ActionButton>
          </div>
        )}
      >
        <form id="p2-share-terms-form" className="nidhi-compact-form-grid nidhi-compact-form-grid--3" onSubmit={handleProposeShareTerms}>
          <label className="workspace-field"><span>{copy.ph2ShareNominalLabel}</span><input className="form-control" value={nominal} onChange={(e) => setNominal(e.target.value)} required /></label>
          <label className="workspace-field"><span>{copy.ph2ShareIssueFeeLabel}</span><input className="form-control" value={issueFee} onChange={(e) => setIssueFee(e.target.value)} required /></label>
          <label className="workspace-field"><span>{copy.ph2MinAdmSharesLabel}</span><input type="number" className="form-control" value={minAdm} onChange={(e) => setMinAdm(e.target.value)} min={0} required /></label>
          <label className="workspace-field"><span>{copy.ph2MinFdSharesLabel}</span><input type="number" className="form-control" value={minFd} onChange={(e) => setMinFd(e.target.value)} min={1} required /></label>
          <label className="workspace-field"><span>{copy.ph2MinRdSharesLabel}</span><input type="number" className="form-control" value={minRd} onChange={(e) => setMinRd(e.target.value)} min={1} required /></label>
          <label className="workspace-field"><span>{copy.ph2MinSavingsSharesLabel}</span><input type="number" className="form-control" value={minSav} onChange={(e) => setMinSav(e.target.value)} min={1} required /></label>
          <label className="workspace-field"><span>{copy.ph2MinAgeLabel}</span><input type="number" className="form-control" value={minAge} onChange={(e) => setMinAge(e.target.value)} min={18} required /></label>
          <label className="workspace-field"><span>{copy.ph2BranchEffectiveLabel}</span><input type="date" className="form-control" value={effFrom} onChange={(e) => setEffFrom(e.target.value)} required /></label>
          <label className="workspace-field"><span>{copy.ph2EffectiveToLabel}</span><input type="date" className="form-control" value={effTo} onChange={(e) => setEffTo(e.target.value)} /></label>
          <label className="workspace-field nidhi-field-span-all"><span>{copy.ph2AoaRefLabel}</span><input className="form-control" value={aoaRef} onChange={(e) => setAoaRef(e.target.value)} /></label>
        </form>
      </ModalDialog>

      {/* Authorized Capital Modal */}
      <ModalDialog
        open={capitalDialogOpen}
        onClose={() => setCapitalDialogOpen(false)}
        variant="standard"
        size="md"
        icon="account_balance"
        title={copy.ph2ProposeCapitalBtn}
        closeLabel={copy.uiCancelBtn}
        footer={(
          <div className="nidhi-setup-wizard-nav">
            <ActionButton type="button" variant="ghost" size="sm" onClick={() => setCapitalDialogOpen(false)}>{copy.uiCancelBtn}</ActionButton>
            <ActionButton type="submit" form="p2-capital-form" variant="primary-pill" size="sm" icon="send" disabled={busy}>{copy.ph2ProposeCapitalBtn}</ActionButton>
          </div>
        )}
      >
        <form
          id="p2-capital-form"
          className="nidhi-compact-form-grid nidhi-compact-form-grid--2"
          onSubmit={(e) => {
            e.preventDefault();
            void postPhase2(
              { action: 'proposeCapitalCeiling', authorizedShares: Number(authShares), nominalValue: nominal, effectiveFrom: capEffFrom, evidenceHash: 'a'.repeat(64), reason: capReason },
              () => setCapitalDialogOpen(false),
            );
          }}
        >
          <label className="workspace-field"><span>{copy.ph2AuthorizedSharesLabel}</span><input type="number" className="form-control" value={authShares} onChange={(e) => setAuthShares(e.target.value)} min={1} required /></label>
          <label className="workspace-field"><span>{copy.ph2BranchEffectiveLabel}</span><input type="date" className="form-control" value={capEffFrom} onChange={(e) => setCapEffFrom(e.target.value)} required /></label>
          <label className="workspace-field nidhi-field-span-all"><span>{copy.ph2LimitReasonLabel}</span><input className="form-control" value={capReason} onChange={(e) => setCapReason(e.target.value)} minLength={3} required /></label>
        </form>
      </ModalDialog>

      {/* Request Additional Shares Modal */}
      <ModalDialog
        open={addSharesDialogOpen}
        onClose={() => setAddSharesDialogOpen(false)}
        variant="standard"
        size="sm"
        icon="add_circle"
        title="Request Additional Share Purchase"
        closeLabel={copy.uiCancelBtn}
        footer={(
          <div className="nidhi-setup-wizard-nav">
            <ActionButton type="button" variant="ghost" size="sm" onClick={() => setAddSharesDialogOpen(false)}>{copy.uiCancelBtn}</ActionButton>
            <ActionButton type="submit" form="p2-add-shares-form" variant="primary-pill" size="sm" icon="send" disabled={busy}>Request Shares</ActionButton>
          </div>
        )}
      >
        <form
          id="p2-add-shares-form"
          className="nidhi-compact-form-grid"
          onSubmit={(e) => {
            e.preventDefault();
            void postPhase2(
              { action: 'requestAdditionalShares', memberId: reqMemberId || sec07.members[0]!.id, shareCount: Number(reqShareCount), idempotencyKey: `ph2-req-${Date.now()}` },
              () => setAddSharesDialogOpen(false),
            );
          }}
        >
          <label className="workspace-field"><span>Member</span>
            <select className="form-control" value={reqMemberId || sec07.members[0]?.id || ''} onChange={(e) => setReqMemberId(e.target.value)}>
              {sec07.members.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.memberNumber} · {m.shareCount} shares)</option>)}
            </select>
          </label>
          <label className="workspace-field"><span>Additional Shares</span><input type="number" className="form-control" value={reqShareCount} onChange={(e) => setReqShareCount(e.target.value)} min={1} required /></label>
        </form>
      </ModalDialog>
    </div>
  );
}
