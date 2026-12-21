'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { DataTable, InlineNotice, StatusBadge } from '@/components/nidhi/ui';
import { NIDHI_CUSTOMER_MEMBERS_PATH, NIDHI_CUSTOMER_SHARES_PATH } from '@/lib/nidhi/edition';
import type { Phase2Copy, Phase2OverviewData, Phase2PostFn } from './phase2Types';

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

  async function handleProposeShareTerms(e: FormEvent) {
    e.preventDefault();
    if (!activePolicyVersion) return;
    await postPhase2({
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
    });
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
            <Link href={`${NIDHI_CUSTOMER_SHARES_PATH}?${scopeQuery}`} className="btn btn-secondary btn-sm">{copy.ph2OpenCanonicalWorkspace}</Link>
          </div>
          <div className="ph1-mini-grid">
            <div className="ph1-subpanel"><strong>Statutory Minimum Layer (Nidhi Rules 7 &amp; 8):</strong> Nominal &ge; &#8377;10.00, Issue Charge &#8377;0.00, Min Age &ge; 18, FD &ge; 10 shares, RD/Savings &ge; 1 share.</div>
            <div className="ph1-subpanel"><strong>Active Effective Policy:</strong> {sec07.effectiveShareTermsId ? `Active Revision Linked` : 'None effective on business date'}</div>
          </div>
          {canMake && (
            <form className="ph1-form-grid" onSubmit={handleProposeShareTerms}>
              <label>{copy.ph2ShareNominalLabel}<input className="form-control" value={nominal} onChange={(e) => setNominal(e.target.value)} required /></label>
              <label>{copy.ph2ShareIssueFeeLabel}<input className="form-control" value={issueFee} onChange={(e) => setIssueFee(e.target.value)} required /></label>
              <label>{copy.ph2MinAdmSharesLabel}<input type="number" className="form-control" value={minAdm} onChange={(e) => setMinAdm(e.target.value)} min={0} required /></label>
              <label>{copy.ph2MinFdSharesLabel}<input type="number" className="form-control" value={minFd} onChange={(e) => setMinFd(e.target.value)} min={1} required /></label>
              <label>{copy.ph2MinRdSharesLabel}<input type="number" className="form-control" value={minRd} onChange={(e) => setMinRd(e.target.value)} min={1} required /></label>
              <label>{copy.ph2MinSavingsSharesLabel}<input type="number" className="form-control" value={minSav} onChange={(e) => setMinSav(e.target.value)} min={1} required /></label>
              <label>{copy.ph2MinAgeLabel}<input type="number" className="form-control" value={minAge} onChange={(e) => setMinAge(e.target.value)} min={18} required /></label>
              <label>{copy.ph2BranchEffectiveLabel}<input type="date" className="form-control" value={effFrom} onChange={(e) => setEffFrom(e.target.value)} required /></label>
              <label>{copy.ph2EffectiveToLabel}<input type="date" className="form-control" value={effTo} onChange={(e) => setEffTo(e.target.value)} /></label>
              <label className="ph1-span-2">{copy.ph2AoaRefLabel}<input className="form-control" value={aoaRef} onChange={(e) => setAoaRef(e.target.value)} /></label>
              <button type="submit" className="btn btn-primary" disabled={busy || !activePolicyVersion}>{copy.ph2ProposeShareTermsBtn}</button>
            </form>
          )}
        </section>
      )}

      {currentScreen === 'P2-S15' && (
        <section className="card workspace-panel" data-testid="screen-p2-s15">
          <div className="card-header"><h3>{copy.ph2ScreenS15}</h3></div>
          <div className="ph1-mini-grid">
            <div className="ph1-subpanel"><strong>Authorized Equity Shares:</strong> {sec07.capital.authorizedShares ?? 'Unset'}</div>
            <div className="ph1-subpanel"><strong>Issued + Reserved:</strong> {sec07.capital.issuedShares} + {sec07.capital.reservedShares} · <strong>Headroom:</strong> {sec07.capital.headroomShares ?? 'N/A'}</div>
          </div>
          {canMake && (
            <form className="ph1-form-grid" onSubmit={(e) => { e.preventDefault(); postPhase2({ action: 'proposeCapitalCeiling', authorizedShares: Number(authShares), nominalValue: nominal, effectiveFrom: capEffFrom, evidenceHash: 'a'.repeat(64), reason: capReason }); }}>
              <label>{copy.ph2AuthorizedSharesLabel}<input type="number" className="form-control" value={authShares} onChange={(e) => setAuthShares(e.target.value)} min={1} required /></label>
              <label>{copy.ph2BranchEffectiveLabel}<input type="date" className="form-control" value={capEffFrom} onChange={(e) => setCapEffFrom(e.target.value)} required /></label>
              <label className="ph1-span-2">{copy.ph2LimitReasonLabel}<input className="form-control" value={capReason} onChange={(e) => setCapReason(e.target.value)} minLength={3} required /></label>
              <button type="submit" className="btn btn-primary" disabled={busy}>{copy.ph2ProposeCapitalBtn}</button>
            </form>
          )}
          <DataTable
            copy={copy}
            columns={[
              { key: 'amt', label: 'Proposed Shares', render: (a) => a.amount },
              { key: 'st', label: 'Status', render: (a) => <StatusBadge status={a.status.toUpperCase()} /> },
              { key: 'act', label: 'Review', render: (a) => canCheck && a.status === 'pending' ? <button type="button" className="btn btn-primary btn-sm" onClick={() => postPhase2({ action: 'approveCapitalCeiling', approvalId: a.id })}>{copy.approveButton}</button> : '—' },
            ]}
            rows={sec07.capital.approvals}
            rowKey={(a) => a.id}
            emptyTitle="No capital revisions"
            emptyDescription="Propose authorized share capital ceiling above."
          />
        </section>
      )}

      {currentScreen === 'P2-S16' && (
        <section className="card workspace-panel" data-testid="screen-p2-s16">
          <div className="card-header"><h3>{copy.ph2ScreenS16}</h3></div>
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
              { key: 'act', label: 'Action', render: (t) => canCheck && !t.approvedAt && t.lastEventAction !== 'RETURNED' ? (
                <div className="ph1-action-row">
                  <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => postPhase2({ action: 'approveShareTerms', termsId: t.id, remarks })}>{copy.approveButton}</button>
                  <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => postPhase2({ action: 'returnShareTerms', termsId: t.id, remarks })}>{copy.ph1ReturnBtn}</button>
                </div>
              ) : '—' },
            ]}
            rows={sec07.shareTerms}
            rowKey={(t) => t.id}
            emptyTitle="No share policy versions"
            emptyDescription="Propose membership & share policy terms in P2-S14."
          />
        </section>
      )}

      {currentScreen === 'P2-S17' && (
        <section className="card workspace-panel" data-testid="screen-p2-s17">
          <div className="card-header">
            <h3>{copy.ph2ScreenS17}</h3>
            <Link href={`${NIDHI_CUSTOMER_MEMBERS_PATH}?${scopeQuery}`} className="btn btn-secondary btn-sm">{copy.ph2OpenCanonicalWorkspace}</Link>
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
            <Link href={`${NIDHI_CUSTOMER_SHARES_PATH}?${scopeQuery}`} className="btn btn-secondary btn-sm">{copy.ph2OpenCanonicalWorkspace}</Link>
          </div>
          {canMake && sec07.members.length > 0 && (
            <form className="ph1-form-grid" onSubmit={(e) => { e.preventDefault(); postPhase2({ action: 'requestAdditionalShares', memberId: reqMemberId || sec07.members[0]!.id, shareCount: Number(reqShareCount), idempotencyKey: `ph2-req-${Date.now()}` }); }}>
              <label>Member
                <select className="form-control" value={reqMemberId || sec07.members[0]!.id} onChange={(e) => setReqMemberId(e.target.value)}>
                  {sec07.members.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.memberNumber} · {m.shareCount} shares)</option>)}
                </select>
              </label>
              <label>Additional Shares<input type="number" className="form-control" value={reqShareCount} onChange={(e) => setReqShareCount(e.target.value)} min={1} required /></label>
              <button type="submit" className="btn btn-primary" disabled={busy}>Request Additional Share Purchase</button>
            </form>
          )}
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
    </div>
  );
}
