'use client';

import Link from 'next/link';
import { useMemo, useState, type FormEvent } from 'react';
import { DataTable, InlineNotice, StatusBadge, type DataColumn } from '@/components/nidhi/ui';
import EvidenceUploader, { type UploadedWorkflowArtifact } from '@/components/nidhi/workflow/EvidenceUploader';
import { NIDHI_CUSTOMER_COMPANY_PATH, NIDHI_CUSTOMER_STAFF_PATH } from '@/lib/nidhi/edition';
import type { Phase2Copy, Phase2OverviewData, Phase2PostFn } from './phase2Types';

export default function Phase2Section05BranchesStaff({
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
  const { actor, sec05, phase1Ref, businessDateIso } = data;
  const canMake = !actor.isReadOnlyViewer && (actor.reviewerRole === 'maker' || actor.isAdmin);
  const canCheck = !actor.isReadOnlyViewer && actor.reviewerRole === 'checker';
  const canAdmin = actor.isAdmin;

  const currentScreen = ['P2-S03', 'P2-S04', 'P2-S05', 'P2-S06', 'P2-S07'].includes(activeScreen)
    ? activeScreen
    : 'P2-S03';

  // P2-S03 search
  const [branchSearch, setBranchSearch] = useState('');
  const filteredBranches = useMemo(() => {
    const q = branchSearch.trim().toLowerCase();
    if (!q) return sec05.branches;
    return sec05.branches.filter(
      (b) =>
        (b.code ?? '').toLowerCase().includes(q) ||
        b.name.toLowerCase().includes(q) ||
        (b.district ?? '').toLowerCase().includes(q) ||
        (b.state ?? '').toLowerCase().includes(q),
    );
  }, [sec05.branches, branchSearch]);

  // P2-S04 branch eligibility form
  const [brCode, setBrCode] = useState('');
  const [brName, setBrName] = useState('');
  const [brType, setBrType] = useState<'REGISTERED_OFFICE' | 'PLANNED'>('PLANNED');
  const [brState, setBrState] = useState(phase1Ref.registeredOfficeState || 'Tamil Nadu');
  const [brDistrict, setBrDistrict] = useState(phase1Ref.registeredOfficeDistrict || 'Chennai');
  const [brAddress, setBrAddress] = useState('');
  const [brEffective, setBrEffective] = useState(businessDateIso);
  const [brProfit3Yr, setBrProfit3Yr] = useState(false);
  const [brFilingsOk, setBrFilingsOk] = useState(false);
  const [brFilingRef, setBrFilingRef] = useState('');
  const [brRdRef, setBrRdRef] = useState('');
  const [brEvArtifacts, setBrEvArtifacts] = useState<UploadedWorkflowArtifact[]>([]);

  // P2-S05 limits & review notes
  const [reviewNotes, setReviewNotes] = useState('');
  const [limBranchId, setLimBranchId] = useState(sec05.branches[0]?.id ?? actor.branchId);
  const [limOpKind, setLimOpKind] = useState('acceptDeposit');
  const [limChannel, setLimChannel] = useState<'BANK' | 'CASH' | 'ALL'>('BANK');
  const [limPerTxn, setLimPerTxn] = useState('50000.00');
  const [limDaily, setLimDaily] = useState('100000.00');
  const [limReason, setLimReason] = useState('Initial sandbox operational ceiling');

  // P2-S06 staff invite
  const [invName, setInvName] = useState('');
  const [invUsername, setInvUsername] = useState('');
  const [invPhone, setInvPhone] = useState('');
  const [invEmail, setInvEmail] = useState('');
  const [invRole, setInvRole] = useState<'admin' | 'agent' | 'superadmin'>('admin');
  const [invBranchId, setInvBranchId] = useState(sec05.branches[0]?.id ?? actor.branchId);
  const [lastInviteResult, setLastInviteResult] = useState<string>('');

  // P2-S07 authority grant & handover
  const [grantUserId, setGrantUserId] = useState(sec05.staff[0]?.id ?? '');
  const [grantRole, setGrantRole] = useState<'maker' | 'checker' | 'teller'>('maker');
  const [grantBranch, setGrantBranch] = useState(sec05.branches[0]?.id ?? actor.branchId);
  const [grantReason, setGrantReason] = useState('Phase 2 scoped branch grant');
  const [grantExpiry, setGrantExpiry] = useState('');
  const [handoverFrom, setHandoverFrom] = useState(sec05.staff[0]?.id ?? '');
  const [handoverTo, setHandoverTo] = useState(sec05.staff[1]?.id ?? '');
  const [handoverReason, setHandoverReason] = useState('Scheduled operator transition');

  const branchColumns: DataColumn<(typeof sec05.branches)[number]>[] = [
    {
      key: 'code',
      label: copy.ph2BranchCodeLabel,
      render: (r) => <strong>{r.code ?? '-'}</strong>,
    },
    {
      key: 'name',
      label: copy.ph2BranchNameLabel,
      render: (r) => (
        <div>
          <div>{r.name}</div>
          <div className="ph1-muted-sm">{r.state ?? '-'} / {r.district ?? '-'}</div>
        </div>
      ),
    },
    {
      key: 'type',
      label: copy.ph2BranchTypeLabel,
      render: (r) => <StatusBadge status={r.isRegisteredOffice ? 'REGISTERED_OFFICE' : r.operationalState} />,
    },
    {
      key: 'status',
      label: copy.statusLabel,
      render: (r) => <StatusBadge status={r.status.toUpperCase()} />,
    },
    {
      key: 'eval',
      label: 'Rule 10 Eval',
      render: (r) => r.latestRevision ? <StatusBadge status={r.latestRevision.evaluationStatus} /> : <span className="ph1-muted-sm">—</span>,
    },
  ];

  async function handleProposeBranch(e: FormEvent, submit: boolean) {
    e.preventDefault();
    await postPhase2({
      action: 'proposeBranchGovernance',
      actionKind: brType === 'REGISTERED_OFFICE' ? 'REGISTER_OFFICE_DESIGNATE' : submit ? 'ELIGIBILITY_ACTIVATION' : 'PLAN_BRANCH',
      proposedState: brType === 'REGISTERED_OFFICE' ? 'REGISTERED_OFFICE' : submit ? 'ACTIVE' : 'PLANNED',
      isRegisteredOffice: brType === 'REGISTERED_OFFICE',
      branchCode: brCode,
      branchName: brName,
      state: brState,
      district: brDistrict,
      address: brAddress,
      profitableThreeYears: brProfit3Yr,
      filingsCurrent: brFilingsOk,
      filingRef: brFilingRef || undefined,
      rdPermissionRef: brRdRef || undefined,
      rdPermissionEvidenceId: brEvArtifacts[0]?.evidenceId,
      evidenceArtifactIds: brEvArtifacts.map((a) => a.evidenceId),
      effectiveFrom: brEffective,
      businessDateIso,
      submit,
    });
  }

  return (
    <div className="ph1-section-shell" data-testid="phase2-section-05">
      <div className="ph1-section-bar">
        <h2>{copy.ph2Sec05Title}</h2>
        <div className="ph1-subtabs" role="tablist">
          {[
            ['P2-S03', copy.ph2ScreenS03],
            ['P2-S04', copy.ph2ScreenS04],
            ['P2-S05', copy.ph2ScreenS05],
            ['P2-S06', copy.ph2ScreenS06],
            ['P2-S07', copy.ph2ScreenS07],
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

      {currentScreen === 'P2-S03' && (
        <section className="card workspace-panel" data-testid="screen-p2-s03">
          <div className="card-header">
            <h3>{copy.ph2ScreenS03}</h3>
            <div className="workspace-filters">
              <input
                type="search"
                className="form-control"
                placeholder="Search code, name, district, state..."
                value={branchSearch}
                onChange={(e) => setBranchSearch(e.target.value)}
              />
              <Link href={`${NIDHI_CUSTOMER_COMPANY_PATH}?${scopeQuery}`} className="btn btn-secondary btn-sm">
                {copy.ph2OpenCanonicalWorkspace}
              </Link>
            </div>
          </div>
          <div className="ph1-mini-grid">
            <div className="ph1-subpanel"><strong>Registered Office:</strong> {sec05.branches.filter((b) => b.isRegisteredOffice).length || 1}</div>
            <div className="ph1-subpanel"><strong>Active Branches:</strong> {data.readiness.optionalBranchesSummary.active}</div>
            <div className="ph1-subpanel"><strong>Planned:</strong> {data.readiness.optionalBranchesSummary.planned}</div>
            <div className="ph1-subpanel"><strong>Held / Servicing / Closed:</strong> {data.readiness.optionalBranchesSummary.held} / {data.readiness.optionalBranchesSummary.servicingOnly} / {data.readiness.optionalBranchesSummary.closed}</div>
          </div>
          <DataTable copy={copy} columns={branchColumns} rows={filteredBranches} rowKey={(r) => r.id} emptyTitle="No branches" emptyDescription="Use P2-S04 to register or plan a branch." />
        </section>
      )}

      {currentScreen === 'P2-S04' && (
        <section className="card workspace-panel" data-testid="screen-p2-s04">
          <div className="card-header"><h3>{copy.ph2ScreenS04}</h3></div>
          <div className="ph1-mini-grid">
            <div className="ph1-subpanel">
              <strong>Registered Office Anchor:</strong> {phase1Ref.registeredOfficeState || '-'} / {phase1Ref.registeredOfficeDistrict || '-'} (excluded from additional branch quota)
            </div>
            <div className="ph1-subpanel">
              <strong>Same-District Active Branches:</strong> {sec05.branches.filter((b) => !b.isRegisteredOffice && b.status === 'active').length} (4th or outside-district requires RD permission; out-of-state barred)
            </div>
          </div>
          <form className="ph1-form-grid" onSubmit={(e) => handleProposeBranch(e, false)}>
            <label>{copy.ph2BranchCodeLabel}<input className="form-control" name="branchCode" value={brCode} onChange={(e) => setBrCode(e.target.value)} required /></label>
            <label>{copy.ph2BranchNameLabel}<input className="form-control" name="branchName" value={brName} onChange={(e) => setBrName(e.target.value)} required /></label>
            <label>{copy.ph2BranchTypeLabel}
              <select className="form-control" value={brType} onChange={(e) => setBrType(e.target.value as 'REGISTERED_OFFICE' | 'PLANNED')}>
                <option value="PLANNED">Planned Additional Branch</option>
                <option value="REGISTERED_OFFICE">Registered Office</option>
              </select>
            </label>
            <label>{copy.ph2BranchStateLabel}<input className="form-control" name="state" value={brState} onChange={(e) => setBrState(e.target.value)} required /></label>
            <label>{copy.ph2BranchDistrictLabel}<input className="form-control" name="district" value={brDistrict} onChange={(e) => setBrDistrict(e.target.value)} required /></label>
            <label>{copy.ph2BranchEffectiveLabel}<input type="date" className="form-control" value={brEffective} onChange={(e) => setBrEffective(e.target.value)} required /></label>
            <label className="ph1-span-2">{copy.ph2BranchAddressLabel}<input className="form-control" name="address" value={brAddress} onChange={(e) => setBrAddress(e.target.value)} required /></label>
            <label><input type="checkbox" checked={brProfit3Yr} onChange={(e) => setBrProfit3Yr(e.target.checked)} /> {copy.ph2ThreeYrProfitLabel}</label>
            <label><input type="checkbox" checked={brFilingsOk} onChange={(e) => setBrFilingsOk(e.target.checked)} /> {copy.ph2FilingsCurrentLabel}</label>
            <label>{copy.ph2FilingRefLabel}<input className="form-control" value={brFilingRef} onChange={(e) => setBrFilingRef(e.target.value)} /></label>
            <label>{copy.ph2RdPermRefLabel}<input className="form-control" value={brRdRef} onChange={(e) => setBrRdRef(e.target.value)} /></label>
            <div className="ph1-span-2">
              <EvidenceUploader
                copy={copy}
                activeBranchId={actor.branchId}
                category="DOCUMENT"
                subjectRef={`branch-${(brCode.trim() || 'new').toLowerCase()}`}
                artifacts={brEvArtifacts}
                onUploaded={(art) => setBrEvArtifacts((p) => [...p, art])}
                disabled={!canMake}
              />
            </div>
            {canMake && (
              <div className="ph1-action-row ph1-span-2">
                <button type="submit" className="btn btn-secondary" disabled={busy}>Save Planned Branch Draft</button>
                <button type="button" className="btn btn-primary" disabled={busy} onClick={(e) => handleProposeBranch(e as unknown as FormEvent, true)}>
                  {copy.ph2ProposeBranchBtn}
                </button>
              </div>
            )}
          </form>
        </section>
      )}

      {currentScreen === 'P2-S05' && (
        <section className="card workspace-panel" data-testid="screen-p2-s05">
          <div className="card-header"><h3>{copy.ph2ScreenS05}</h3></div>
          <div className="ph1-subpanel">
            <h4>Pending Branch Governance Reviews</h4>
            {canCheck && (
              <label>{copy.ph1ReviewNotesLabel}<input className="form-control" value={reviewNotes} onChange={(e) => setReviewNotes(e.target.value)} /></label>
            )}
            <div className="ph1-list-stack">
              {sec05.branches.filter((b) => b.latestRevision?.approvalStatus === 'SUBMITTED').map((b) => (
                <div key={b.id} className="ph1-revision-row">
                  <span><strong>{b.name}</strong> ({b.code}) · {b.latestRevision?.proposedState} · Eff {b.latestRevision?.effectiveFrom}</span>
                  {canCheck && b.latestRevision && (
                    <div className="ph1-action-row">
                      <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => postPhase2({ action: 'reviewBranchGovernance', revisionId: b.latestRevision!.id, actionDecision: 'APPROVE', notes: reviewNotes || 'Approved branch governance', businessDateIso })}>
                        {copy.ph2ApproveBranchBtn}
                      </button>
                    </div>
                  )}
                </div>
              ))}
              {sec05.branches.filter((b) => b.latestRevision?.approvalStatus === 'SUBMITTED').length === 0 && (
                <p className="ph1-muted-sm">No branch governance revisions awaiting Checker approval.</p>
              )}
            </div>
          </div>

          <div className="ph1-subpanel">
            <h4>Branch Per-Transaction &amp; Daily Cumulative Limits</h4>
            <form className="ph1-form-grid" onSubmit={(e) => { e.preventDefault(); postPhase2({ action: 'proposeBranchLimit', branchId: limBranchId, operationKind: limOpKind, channel: limChannel, perTxnCap: limPerTxn, dailyCumulativeCap: limDaily, effectiveFrom: businessDateIso, reason: limReason }); }}>
              <label>Branch
                <select className="form-control" value={limBranchId} onChange={(e) => setLimBranchId(e.target.value)}>
                  {sec05.branches.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
                </select>
              </label>
              <label>{copy.ph2LimitOpKindLabel}<input className="form-control" value={limOpKind} onChange={(e) => setLimOpKind(e.target.value)} required /></label>
              <label>{copy.ph2LimitChannelLabel}
                <select className="form-control" value={limChannel} onChange={(e) => setLimChannel(e.target.value as 'BANK' | 'CASH' | 'ALL')}>
                  <option value="BANK">BANK</option><option value="CASH">CASH</option><option value="ALL">ALL</option>
                </select>
              </label>
              <label>{copy.ph2LimitPerTxnLabel}<input className="form-control" value={limPerTxn} onChange={(e) => setLimPerTxn(e.target.value)} required /></label>
              <label>{copy.ph2LimitDailyCapLabel}<input className="form-control" value={limDaily} onChange={(e) => setLimDaily(e.target.value)} required /></label>
              <label>{copy.ph2LimitReasonLabel}<input className="form-control" value={limReason} onChange={(e) => setLimReason(e.target.value)} required /></label>
              {canMake && <button type="submit" className="btn btn-primary" disabled={busy}>{copy.ph2ProposeLimitBtn}</button>}
            </form>
            <DataTable
              copy={copy}
              columns={[
                { key: 'op', label: 'Operation / Channel', render: (r) => `${r.operationKind} (${r.channel})` },
                { key: 'caps', label: 'Per-Txn / Daily Cap', render: (r) => `₹${r.perTxnCap} / ₹${r.dailyCumulativeCap}` },
                { key: 'used', label: 'Utilized Today', render: (r) => `₹${r.utilizedToday}` },
                { key: 'st', label: 'Status', render: (r) => <StatusBadge status={r.approvalStatus} /> },
                { key: 'act', label: 'Action', render: (r) => canCheck && r.approvalStatus === 'SUBMITTED' ? <button type="button" className="btn btn-primary btn-sm" onClick={() => postPhase2({ action: 'reviewBranchLimit', limitRevisionId: r.id, actionDecision: 'APPROVE', notes: reviewNotes || 'Branch limit verified' })}>{copy.approveButton}</button> : '—' },
              ]}
              rows={sec05.limits}
              rowKey={(r) => r.id}
              emptyTitle="No limits defined"
              emptyDescription="Propose branch limits above."
            />
          </div>
        </section>
      )}

      {currentScreen === 'P2-S06' && (
        <section className="card workspace-panel" data-testid="screen-p2-s06">
          <div className="card-header">
            <h3>{copy.ph2ScreenS06}</h3>
            <Link href={`${NIDHI_CUSTOMER_STAFF_PATH}?${scopeQuery}`} className="btn btn-secondary btn-sm">{copy.ph2OpenCanonicalWorkspace}</Link>
          </div>
          {canAdmin && (
            <form className="ph1-form-grid" onSubmit={(e) => { e.preventDefault(); postPhase2({ action: 'inviteStaff', name: invName, username: invUsername, phone: invPhone, email: invEmail, role: invRole, branchId: invBranchId }, (res) => { const d = res as { invitePath?: string; inviteCode?: string }; setLastInviteResult(d.inviteCode ? `Invite generated cleanly (expiry 24h, path redacted in logs)` : 'Invited'); }); }}>
              <label>Staff Full Name<input className="form-control" value={invName} onChange={(e) => setInvName(e.target.value)} required /></label>
              <label>Username<input className="form-control" value={invUsername} onChange={(e) => setInvUsername(e.target.value)} required /></label>
              <label>Phone<input className="form-control" value={invPhone} onChange={(e) => setInvPhone(e.target.value)} required /></label>
              <label>Email<input type="email" className="form-control" value={invEmail} onChange={(e) => setInvEmail(e.target.value)} required /></label>
              <label>App Role
                <select className="form-control" value={invRole} onChange={(e) => setInvRole(e.target.value as 'admin' | 'agent' | 'superadmin')}>
                  <option value="admin">admin</option><option value="agent">agent</option><option value="superadmin">superadmin</option>
                </select>
              </label>
              <label>Assigned Branch
                <select className="form-control" value={invBranchId} onChange={(e) => setInvBranchId(e.target.value)}>
                  {sec05.branches.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
                </select>
              </label>
              <button type="submit" className="btn btn-primary" disabled={busy}>Invite Named Staff</button>
            </form>
          )}
          {lastInviteResult && <InlineNotice tone="success" message={lastInviteResult} />}
          <DataTable
            copy={copy}
            columns={[
              { key: 'name', label: 'Name / Username', render: (u) => `${u.name} (${u.username})` },
              { key: 'role', label: 'App Role', render: (u) => u.role },
              { key: 'branch', label: 'Branch', render: (u) => u.branchLabel || '-' },
              {
                key: 'auth',
                label: 'Effective Authority',
                render: (u) =>
                  sec05.grants
                    .filter((g) => g.userId === u.id && !g.revokedAt && (!g.expiresAt || new Date(g.expiresAt).getTime() > Date.now()))
                    .map((g) => `${g.role}:${g.branchId}`)
                    .join(', ') ||
                  u.reviewerTag ||
                  'None',
              },
              { key: 'st', label: 'Status', render: (u) => <StatusBadge status={u.status.toUpperCase()} /> },
            ]}
            rows={sec05.staff}
            rowKey={(u) => u.id}
            emptyTitle="No staff"
            emptyDescription="Invite staff above."
          />
        </section>
      )}

      {currentScreen === 'P2-S07' && (
        <section className="card workspace-panel" data-testid="screen-p2-s07">
          <div className="card-header"><h3>{copy.ph2ScreenS07}</h3></div>
          {canAdmin && (
            <div className="ph1-mini-grid">
              <form className="ph1-subpanel ph1-form-grid" onSubmit={(e) => { e.preventDefault(); postPhase2({ action: 'grantAuthority', targetUserId: grantUserId, authorityRole: grantRole, branchId: grantBranch, reason: grantReason, ...(grantExpiry ? { expiresAt: new Date(`${grantExpiry}T23:59:59.000Z`).toISOString(), isDelegation: true } : {}) }); }}>
                <h4 className="ph1-span-2">Propose / Grant Scoped Authority</h4>
                <label>Staff Member
                  <select className="form-control" value={grantUserId} onChange={(e) => setGrantUserId(e.target.value)}>
                    {sec05.staff.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.username})</option>)}
                  </select>
                </label>
                <label>Financial Capability
                  <select className="form-control" value={grantRole} onChange={(e) => setGrantRole(e.target.value as 'maker' | 'checker' | 'teller')}>
                    <option value="maker">maker</option><option value="checker">checker</option><option value="teller">teller</option>
                  </select>
                </label>
                <label>Branch Scope
                  <select className="form-control" value={grantBranch} onChange={(e) => setGrantBranch(e.target.value)}>
                    {sec05.branches.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
                    <option value="*">All Branches (*)</option>
                  </select>
                </label>
                <label>Delegation Expiry (optional)<input type="date" className="form-control" value={grantExpiry} onChange={(e) => setGrantExpiry(e.target.value)} /></label>
                <label className="ph1-span-2">Reason<input className="form-control" value={grantReason} onChange={(e) => setGrantReason(e.target.value)} required /></label>
                <button type="submit" className="btn btn-primary" disabled={busy}>Grant Authority</button>
              </form>

              <form className="ph1-subpanel ph1-form-grid" onSubmit={(e) => { e.preventDefault(); postPhase2({ action: 'reassignTasks', fromUserId: handoverFrom, toUserId: handoverTo, reason: handoverReason }); }}>
                <h4 className="ph1-span-2">Work Reassignment / Handover (Preserves Originator)</h4>
                <label>From Staff
                  <select className="form-control" value={handoverFrom} onChange={(e) => setHandoverFrom(e.target.value)}>
                    {sec05.staff.map((u) => <option key={u.id} value={u.id}>{u.username}</option>)}
                  </select>
                </label>
                <label>To Successor
                  <select className="form-control" value={handoverTo} onChange={(e) => setHandoverTo(e.target.value)}>
                    {sec05.staff.map((u) => <option key={u.id} value={u.id}>{u.username}</option>)}
                  </select>
                </label>
                <label className="ph1-span-2">Handover Reason<input className="form-control" value={handoverReason} onChange={(e) => setHandoverReason(e.target.value)} required /></label>
                <button type="submit" className="btn btn-secondary" disabled={busy}>Reassign Pending Tasks</button>
              </form>
            </div>
          )}
          <DataTable
            copy={copy}
            columns={[
              { key: 'user', label: 'Staff ID', render: (g) => sec05.staff.find((s) => s.id === g.userId)?.username ?? g.userId },
              { key: 'role', label: 'Capability', render: (g) => g.role },
              { key: 'br', label: 'Branch', render: (g) => g.branchId },
              { key: 'st', label: 'State', render: (g) => <StatusBadge status={g.revokedAt ? 'REVOKED' : g.isDelegation ? 'DELEGATED' : 'ACTIVE'} /> },
              { key: 'act', label: 'Actions', render: (g) => canAdmin && !g.revokedAt ? (
                <div className="ph1-action-row">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => postPhase2({ action: 'revokeAuthority', grantId: g.id, reason: 'Admin revoked' })}>Revoke Grant</button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => postPhase2({ action: 'revokeStaffSession', targetUserId: g.userId })}>Revoke Sessions</button>
                </div>
              ) : '—' },
            ]}
            rows={sec05.grants}
            rowKey={(g) => g.id}
            emptyTitle="No grants"
            emptyDescription="Grant scoped financial capabilities above."
          />
        </section>
      )}
    </div>
  );
}
