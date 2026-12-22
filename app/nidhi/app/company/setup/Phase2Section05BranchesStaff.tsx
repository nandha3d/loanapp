'use client';

import Link from 'next/link';
import { useMemo, useState, type FormEvent } from 'react';
import { ActionButton, DataTable, InlineNotice, MetricStrip, ModalDialog, StatusBadge, type DataColumn, type MetricItem } from '@/components/nidhi/ui';
import EvidenceUploader, { type UploadedWorkflowArtifact } from '@/components/nidhi/workflow/EvidenceUploader';
import { NIDHI_CUSTOMER_COMPANY_PATH, NIDHI_CUSTOMER_STAFF_PATH } from '@/lib/nidhi/edition';
import type { Phase2Copy, Phase2OverviewData, Phase2PostFn } from './phase2Types';

type StaffRow = Phase2OverviewData['sec05']['staff'][number];
type BranchRow = Phase2OverviewData['sec05']['branches'][number];
type LimitRow = Phase2OverviewData['sec05']['limits'][number];
type GrantRow = Phase2OverviewData['sec05']['grants'][number];

function withScope(base: string, scopeQuery: string, extra?: Record<string, string>): string {
  const params = new URLSearchParams(scopeQuery ? scopeQuery.replace(/^\?/, '') : '');
  if (extra) {
    for (const [k, v] of Object.entries(extra)) params.set(k, v);
  }
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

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

  const currentScreen =
    activeScreen === 'P2-S04'
      ? 'P2-S03'
      : ['P2-S03', 'P2-S05', 'P2-S06', 'P2-S07'].includes(activeScreen)
        ? activeScreen
        : 'P2-S03';

  function resolveBranchLabel(branchId?: string | null): string {
    if (!branchId) return '-';
    if (branchId === '*') return copy.uiAllBranchesLabel;
    const br = sec05.branches.find((b) => b.id === branchId);
    return br ? `${br.name}${br.code ? ` (${br.code})` : ''}` : branchId;
  }

  // P2-S03 search + branch edit dialog
  const [branchSearch, setBranchSearch] = useState('');
  const [branchDialogOpen, setBranchDialogOpen] = useState(false);
  const [editBranchId, setEditBranchId] = useState('');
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
  const [brState, setBrState] = useState(phase1Ref.registeredOfficeState || '');
  const [brDistrict, setBrDistrict] = useState(phase1Ref.registeredOfficeDistrict || '');
  const [brAddress, setBrAddress] = useState('');
  const [brEffective, setBrEffective] = useState(businessDateIso);
  const [brProfit3Yr, setBrProfit3Yr] = useState(false);
  const [brFilingsOk, setBrFilingsOk] = useState(false);
  const [brFilingRef, setBrFilingRef] = useState('');
  const [brRdRef, setBrRdRef] = useState('');
  const [brEvArtifacts, setBrEvArtifacts] = useState<UploadedWorkflowArtifact[]>([]);

  // P2-S05 limits dialog & review notes
  const [reviewNotes, setReviewNotes] = useState('');
  const [limitDialogOpen, setLimitDialogOpen] = useState(false);
  const [limBranchId, setLimBranchId] = useState(sec05.branches[0]?.id ?? actor.branchId);
  const [limOpKind, setLimOpKind] = useState('acceptDeposit');
  const [limChannel, setLimChannel] = useState<'BANK' | 'CASH' | 'ALL'>('BANK');
  const [limPerTxn, setLimPerTxn] = useState('50000.00');
  const [limDaily, setLimDaily] = useState('100000.00');
  const [limReason, setLimReason] = useState('Initial sandbox operational ceiling');

  // P2-S06 staff invite & edit dialogs
  const [inviteDialogOpen, setInviteDialogOpen] = useState(false);
  const [invName, setInvName] = useState('');
  const [invUsername, setInvUsername] = useState('');
  const [invPhone, setInvPhone] = useState('');
  const [invEmail, setInvEmail] = useState('');
  const [invRole, setInvRole] = useState<'admin' | 'agent' | 'superadmin'>('admin');
  const [invBranchId, setInvBranchId] = useState(sec05.branches[0]?.id ?? actor.branchId);
  const [lastInviteResult, setLastInviteResult] = useState<string>('');

  const [editStaffUser, setEditStaffUser] = useState<StaffRow | null>(null);
  const [editStaffRole, setEditStaffRole] = useState<'admin' | 'agent' | 'superadmin'>('admin');
  const [editStaffBranchId, setEditStaffBranchId] = useState(sec05.branches[0]?.id ?? actor.branchId);

  // P2-S07 authority grant & handover dialogs
  const [grantDialogOpen, setGrantDialogOpen] = useState(false);
  const [handoverDialogOpen, setHandoverDialogOpen] = useState(false);
  const [grantUserId, setGrantUserId] = useState(sec05.staff[0]?.id ?? '');
  const [grantRole, setGrantRole] = useState<'maker' | 'checker' | 'teller'>('maker');
  const [grantBranch, setGrantBranch] = useState(sec05.branches[0]?.id ?? actor.branchId);
  const [grantReason, setGrantReason] = useState('Phase 2 scoped branch grant');
  const [grantExpiry, setGrantExpiry] = useState('');
  const [handoverFrom, setHandoverFrom] = useState(sec05.staff[0]?.id ?? '');
  const [handoverTo, setHandoverTo] = useState(sec05.staff[1]?.id ?? '');
  const [handoverReason, setHandoverReason] = useState('Scheduled operator transition');

  function openBranchDialog(branch?: BranchRow) {
    if (branch) {
      setEditBranchId(branch.id);
      setBrCode(branch.code ?? '');
      setBrName(branch.name);
      setBrType(branch.isRegisteredOffice ? 'REGISTERED_OFFICE' : 'PLANNED');
      setBrState(branch.state ?? phase1Ref.registeredOfficeState ?? '');
      setBrDistrict(branch.district ?? phase1Ref.registeredOfficeDistrict ?? '');
      setBrAddress(branch.address ?? '');
      setBrEffective(branch.effectiveFrom ?? businessDateIso);
    } else {
      setEditBranchId('');
      setBrCode('');
      setBrName('');
      setBrType('PLANNED');
      setBrState(phase1Ref.registeredOfficeState || '');
      setBrDistrict(phase1Ref.registeredOfficeDistrict || '');
      setBrAddress('');
      setBrEffective(businessDateIso);
    }
    setBrProfit3Yr(false);
    setBrFilingsOk(false);
    setBrFilingRef('');
    setBrRdRef('');
    setBrEvArtifacts([]);
    setBranchDialogOpen(true);
  }

  function openLimitDialog(row?: LimitRow) {
    if (row) {
      setLimBranchId(row.branchId);
      setLimOpKind(row.operationKind);
      setLimChannel(row.channel as 'BANK' | 'CASH' | 'ALL');
      setLimPerTxn(row.perTxnCap);
      setLimDaily(row.dailyCumulativeCap);
      setLimReason(row.reason ?? 'Revised branch operational ceiling');
    } else {
      setLimBranchId(sec05.branches[0]?.id ?? actor.branchId);
      setLimOpKind('acceptDeposit');
      setLimChannel('BANK');
      setLimPerTxn('50000.00');
      setLimDaily('100000.00');
      setLimReason('Initial sandbox operational ceiling');
    }
    setLimitDialogOpen(true);
  }

  function openEditStaffDialog(u: StaffRow) {
    setEditStaffUser(u);
    setEditStaffRole((u.role === 'superadmin' || u.role === 'admin' || u.role === 'agent' ? u.role : 'admin'));
    setEditStaffBranchId(u.branchId ?? sec05.branches[0]?.id ?? actor.branchId);
  }

  function openGrantDialog(g?: GrantRow) {
    if (g) {
      setGrantUserId(g.userId);
      setGrantRole(g.role as 'maker' | 'checker' | 'teller');
      setGrantBranch(g.branchId);
      setGrantReason('Updated scoped branch grant');
      setGrantExpiry(g.expiresAt ? g.expiresAt.slice(0, 10) : '');
    } else {
      setGrantUserId(sec05.staff[0]?.id ?? '');
      setGrantRole('maker');
      setGrantBranch(sec05.branches[0]?.id ?? actor.branchId);
      setGrantReason('Phase 2 scoped branch grant');
      setGrantExpiry('');
    }
    setGrantDialogOpen(true);
  }

  const branchColumns: DataColumn<BranchRow>[] = [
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
    {
      key: 'act',
      label: copy.customerActionsCol,
      render: (r) => canMake ? (
        <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => openBranchDialog(r)}>
          {copy.uiEditAction}
        </button>
      ) : '—',
    },
  ];

  async function handleProposeBranch(e: FormEvent | null, submit: boolean) {
    e?.preventDefault();
    await postPhase2(
      {
        action: 'proposeBranchGovernance',
        ...(editBranchId ? { branchId: editBranchId } : {}),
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
      },
      () => setBranchDialogOpen(false),
    );
  }

  return (
    <div className="ph1-section-shell" data-testid="phase2-section-05">
      <div className="ph1-section-bar">
        <h2>{copy.ph2Sec05Title}</h2>
        <div className="ph1-subtabs" role="tablist">
          {[
            ['P2-S03', copy.ph2ScreenS03],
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
            <div className="nidhi-p2-toolbar">
              <input
                type="search"
                className="form-control"
                placeholder="Search code, name, district, state..."
                value={branchSearch}
                onChange={(e) => setBranchSearch(e.target.value)}
              />
              {canMake && (
                <ActionButton type="button" variant="primary-pill" size="sm" icon="add" disabled={busy} onClick={() => openBranchDialog()}>
                  {copy.ph2ProposeBranchBtn}
                </ActionButton>
              )}
              {canAdmin && (
                <Link href={withScope(NIDHI_CUSTOMER_COMPANY_PATH, scopeQuery)} className="btn btn-secondary btn-sm">
                  {copy.ph2OpenCanonicalWorkspace}
                </Link>
              )}
            </div>
          </div>
          <MetricStrip
            variant="wave-compact"
            size="sm"
            ariaLabel={copy.ph2ScreenS03}
            items={[
              { id: 'reg-office', icon: 'business', label: 'Registered Office', value: String(sec05.branches.filter((b) => b.isRegisteredOffice).length || 1), tone: 'primary' },
              { id: 'active-br', icon: 'check_circle', label: 'Active Branches', value: String(data.readiness.optionalBranchesSummary.active), tone: 'success' },
              { id: 'planned-br', icon: 'schedule', label: 'Planned', value: String(data.readiness.optionalBranchesSummary.planned), tone: 'info' },
              { id: 'held-br', icon: 'pause_circle', label: 'Held / Servicing / Closed', value: `${data.readiness.optionalBranchesSummary.held} / ${data.readiness.optionalBranchesSummary.servicingOnly} / ${data.readiness.optionalBranchesSummary.closed}`, tone: 'warning' },
            ] satisfies MetricItem[]}
          />
          <div className="nidhi-rule10-strip">
            <span><strong>Registered Office Anchor:</strong> {phase1Ref.registeredOfficeState || '-'} / {phase1Ref.registeredOfficeDistrict || '-'} (excluded from additional branch quota)</span>
            <span><strong>Same-District Active Branches:</strong> {sec05.branches.filter((b) => !b.isRegisteredOffice && b.status === 'active').length} (4th or outside-district requires RD permission; out-of-state barred)</span>
          </div>
          <DataTable copy={copy} columns={branchColumns} rows={filteredBranches} rowKey={(r) => r.id} emptyTitle="No branches" emptyDescription="Use Propose Branch to register or plan a branch." />
        </section>
      )}

      {currentScreen === 'P2-S05' && (
        <section className="card workspace-panel" data-testid="screen-p2-s05">
          <div className="card-header">
            <h3>{copy.ph2ScreenS05}</h3>
            {canMake && (
              <ActionButton type="button" variant="primary-pill" size="sm" icon="add" disabled={busy} onClick={() => openLimitDialog()}>
                {copy.ph2ProposeLimitBtn}
              </ActionButton>
            )}
          </div>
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
            <DataTable
              copy={copy}
              columns={[
                { key: 'br', label: copy.branch, render: (r) => resolveBranchLabel(r.branchId) },
                { key: 'op', label: 'Operation / Channel', render: (r) => `${r.operationKind} (${r.channel})` },
                { key: 'caps', label: 'Per-Txn / Daily Cap', render: (r) => `₹${r.perTxnCap} / ₹${r.dailyCumulativeCap}` },
                { key: 'used', label: 'Utilized Today', render: (r) => `₹${r.utilizedToday}` },
                { key: 'st', label: 'Status', render: (r) => <StatusBadge status={r.approvalStatus} /> },
                {
                  key: 'act',
                  label: copy.customerActionsCol,
                  render: (r) => (
                    <div className="ph1-action-row">
                      {canMake && (
                        <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => openLimitDialog(r)}>
                          {copy.uiReviseAction}
                        </button>
                      )}
                      {canCheck && r.approvalStatus === 'SUBMITTED' && (
                        <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => postPhase2({ action: 'reviewBranchLimit', limitRevisionId: r.id, actionDecision: 'APPROVE', notes: reviewNotes || 'Branch limit verified' })}>
                          {copy.approveButton}
                        </button>
                      )}
                      {!canMake && !(canCheck && r.approvalStatus === 'SUBMITTED') && '—'}
                    </div>
                  ),
                },
              ]}
              rows={sec05.limits}
              rowKey={(r) => r.id}
              emptyTitle="No limits defined"
              emptyDescription="Propose branch limits using the button above."
            />
          </div>
        </section>
      )}

      {currentScreen === 'P2-S06' && (
        <section className="card workspace-panel" data-testid="screen-p2-s06">
          <div className="card-header">
            <h3>{copy.ph2ScreenS06}</h3>
            <div className="ph1-action-row">
              {canAdmin && (
                <ActionButton type="button" variant="primary-pill" size="sm" icon="person_add" disabled={busy} onClick={() => setInviteDialogOpen(true)}>
                  {copy.ph2InviteStaffBtn}
                </ActionButton>
              )}
              {canAdmin && (
                <Link href={withScope(NIDHI_CUSTOMER_STAFF_PATH, scopeQuery)} className="btn btn-secondary btn-sm">{copy.ph2OpenCanonicalWorkspace}</Link>
              )}
            </div>
          </div>
          {!canAdmin && <InlineNotice tone="info" message={copy.ph2StaffAdminOnlyNotice} />}
          {lastInviteResult && <InlineNotice tone="success" message={lastInviteResult} />}
          <DataTable
            copy={copy}
            columns={[
              { key: 'name', label: 'Name / Username', render: (u) => `${u.name} (${u.username})` },
              { key: 'role', label: 'App Role', render: (u) => u.role },
              {
                key: 'branch',
                label: 'Branch',
                render: (u) => {
                  if (u.branchLabel && u.branchLabel !== '-') return u.branchLabel;
                  if (u.branchId) return resolveBranchLabel(u.branchId);
                  const activeGrant = sec05.grants.find((g) => g.userId === u.id && !g.revokedAt && g.branchId !== '*');
                  return activeGrant ? resolveBranchLabel(activeGrant.branchId) : '-';
                },
              },
              {
                key: 'auth',
                label: 'Effective Authority',
                render: (u) =>
                  sec05.grants
                    .filter((g) => g.userId === u.id && !g.revokedAt && (!g.expiresAt || new Date(g.expiresAt).getTime() > Date.now()))
                    .map((g) => `${g.role} · ${resolveBranchLabel(g.branchId)}`)
                    .join(', ') ||
                  u.reviewerTag ||
                  'None',
              },
              { key: 'st', label: 'Status', render: (u) => <StatusBadge status={u.status.toUpperCase()} /> },
              {
                key: 'act',
                label: copy.customerActionsCol,
                render: (u) => canAdmin ? (
                  <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => openEditStaffDialog(u)}>
                    {copy.uiEditAction}
                  </button>
                ) : '—',
              },
            ]}
            rows={sec05.staff}
            rowKey={(u) => u.id}
            emptyTitle="No staff"
            emptyDescription="Invite staff using the button above."
          />
        </section>
      )}

      {currentScreen === 'P2-S07' && (
        <section className="card workspace-panel" data-testid="screen-p2-s07">
          <div className="card-header">
            <h3>{copy.ph2ScreenS07}</h3>
            {canAdmin && (
              <div className="ph1-action-row">
                <ActionButton type="button" variant="primary-pill" size="sm" icon="add" disabled={busy} onClick={() => openGrantDialog()}>
                  {copy.ph2GrantAuthorityBtn}
                </ActionButton>
                <ActionButton type="button" variant="outline-pill" size="sm" icon="swap_horiz" disabled={busy} onClick={() => setHandoverDialogOpen(true)}>
                  {copy.ph2HandoverTasksBtn}
                </ActionButton>
              </div>
            )}
          </div>
          {!canAdmin && <InlineNotice tone="info" message={copy.ph2AuthorityAdminOnlyNotice} />}
          <DataTable
            copy={copy}
            columns={[
              { key: 'user', label: 'Staff ID', render: (g) => sec05.staff.find((s) => s.id === g.userId)?.username ?? g.userId },
              { key: 'role', label: 'Capability', render: (g) => g.role },
              { key: 'br', label: 'Branch', render: (g) => resolveBranchLabel(g.branchId) },
              { key: 'st', label: 'State', render: (g) => <StatusBadge status={g.revokedAt ? 'REVOKED' : g.isDelegation ? 'DELEGATED' : 'ACTIVE'} /> },
              {
                key: 'act',
                label: copy.customerActionsCol,
                render: (g) => canAdmin ? (
                  <div className="ph1-action-row">
                    <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => openGrantDialog(g)}>
                      {copy.uiEditAction}
                    </button>
                    {!g.revokedAt && (
                      <>
                        <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => postPhase2({ action: 'revokeAuthority', grantId: g.id, reason: 'Admin revoked' })}>Revoke Grant</button>
                        <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => postPhase2({ action: 'revokeStaffSession', targetUserId: g.userId })}>Revoke Sessions</button>
                      </>
                    )}
                  </div>
                ) : '—',
              },
            ]}
            rows={sec05.grants}
            rowKey={(g) => g.id}
            emptyTitle="No grants"
            emptyDescription="Grant scoped financial capabilities using the button above."
          />
        </section>
      )}

      {/* Branch Governance Create/Edit Modal */}
      <ModalDialog
        open={branchDialogOpen}
        onClose={() => setBranchDialogOpen(false)}
        variant="standard"
        size="lg"
        icon="account_tree"
        title={editBranchId ? `${copy.uiEditAction} · ${brName || brCode}` : copy.ph2ProposeBranchBtn}
        closeLabel={copy.uiCancelBtn}
        footer={(
          <div className="nidhi-setup-wizard-nav">
            <ActionButton type="button" variant="ghost" size="sm" onClick={() => setBranchDialogOpen(false)}>
              {copy.uiCancelBtn}
            </ActionButton>
            <ActionButton type="submit" form="p2-branch-form" variant="outline-pill" size="sm" disabled={busy}>
              Save Planned Branch Draft
            </ActionButton>
            <ActionButton type="button" variant="primary-pill" size="sm" icon="send" disabled={busy} onClick={() => void handleProposeBranch(null, true)}>
              {copy.ph2ProposeBranchBtn}
            </ActionButton>
          </div>
        )}
      >
        <form id="p2-branch-form" className="nidhi-compact-form-grid nidhi-compact-form-grid--3" onSubmit={(e) => handleProposeBranch(e, false)}>
          <label className="workspace-field"><span>{copy.ph2BranchCodeLabel}</span><input className="form-control" name="branchCode" value={brCode} onChange={(e) => setBrCode(e.target.value)} required /></label>
          <label className="workspace-field"><span>{copy.ph2BranchNameLabel}</span><input className="form-control" name="branchName" value={brName} onChange={(e) => setBrName(e.target.value)} required /></label>
          <label className="workspace-field"><span>{copy.ph2BranchTypeLabel}</span>
            <select className="form-control" value={brType} onChange={(e) => setBrType(e.target.value as 'REGISTERED_OFFICE' | 'PLANNED')}>
              <option value="PLANNED">Planned Additional Branch</option>
              <option value="REGISTERED_OFFICE">Registered Office</option>
            </select>
          </label>
          <label className="workspace-field"><span>{copy.ph2BranchStateLabel}</span><input className="form-control" name="state" value={brState} onChange={(e) => setBrState(e.target.value)} required /></label>
          <label className="workspace-field"><span>{copy.ph2BranchDistrictLabel}</span><input className="form-control" name="district" value={brDistrict} onChange={(e) => setBrDistrict(e.target.value)} required /></label>
          <label className="workspace-field"><span>{copy.ph2BranchEffectiveLabel}</span><input type="date" className="form-control" value={brEffective} onChange={(e) => setBrEffective(e.target.value)} required /></label>
          <label className="workspace-field nidhi-field-span-all"><span>{copy.ph2BranchAddressLabel}</span><input className="form-control" name="address" value={brAddress} onChange={(e) => setBrAddress(e.target.value)} required /></label>
          <label className="workspace-field"><span><input type="checkbox" checked={brProfit3Yr} onChange={(e) => setBrProfit3Yr(e.target.checked)} /> {copy.ph2ThreeYrProfitLabel}</span></label>
          <label className="workspace-field"><span><input type="checkbox" checked={brFilingsOk} onChange={(e) => setBrFilingsOk(e.target.checked)} /> {copy.ph2FilingsCurrentLabel}</span></label>
          <label className="workspace-field"><span>{copy.ph2FilingRefLabel}</span><input className="form-control" value={brFilingRef} onChange={(e) => setBrFilingRef(e.target.value)} /></label>
          <label className="workspace-field nidhi-field-span-all"><span>{copy.ph2RdPermRefLabel}</span><input className="form-control" value={brRdRef} onChange={(e) => setBrRdRef(e.target.value)} /></label>
          <div className="nidhi-field-span-all">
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
        </form>
      </ModalDialog>

      {/* Branch Limit Create/Revise Modal */}
      <ModalDialog
        open={limitDialogOpen}
        onClose={() => setLimitDialogOpen(false)}
        variant="standard"
        size="md"
        icon="tune"
        title={copy.ph2ProposeLimitBtn}
        closeLabel={copy.uiCancelBtn}
        footer={(
          <div className="nidhi-setup-wizard-nav">
            <ActionButton type="button" variant="ghost" size="sm" onClick={() => setLimitDialogOpen(false)}>{copy.uiCancelBtn}</ActionButton>
            <ActionButton type="submit" form="p2-limit-form" variant="primary-pill" size="sm" icon="send" disabled={busy}>{copy.ph2ProposeLimitBtn}</ActionButton>
          </div>
        )}
      >
        <form
          id="p2-limit-form"
          className="nidhi-compact-form-grid nidhi-compact-form-grid--2"
          onSubmit={(e) => {
            e.preventDefault();
            void postPhase2(
              {
                action: 'proposeBranchLimit',
                branchId: limBranchId,
                operationKind: limOpKind,
                channel: limChannel,
                perTxnCap: limPerTxn,
                dailyCumulativeCap: limDaily,
                effectiveFrom: businessDateIso,
                reason: limReason,
              },
              () => setLimitDialogOpen(false),
            );
          }}
        >
          <label className="workspace-field"><span>{copy.branch}</span>
            <select className="form-control" value={limBranchId} onChange={(e) => setLimBranchId(e.target.value)}>
              {sec05.branches.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
            </select>
          </label>
          <label className="workspace-field"><span>{copy.ph2LimitOpKindLabel}</span><input className="form-control" value={limOpKind} onChange={(e) => setLimOpKind(e.target.value)} required /></label>
          <label className="workspace-field"><span>{copy.ph2LimitChannelLabel}</span>
            <select className="form-control" value={limChannel} onChange={(e) => setLimChannel(e.target.value as 'BANK' | 'CASH' | 'ALL')}>
              <option value="BANK">BANK</option><option value="CASH">CASH</option><option value="ALL">ALL</option>
            </select>
          </label>
          <label className="workspace-field"><span>{copy.ph2LimitPerTxnLabel}</span><input className="form-control" value={limPerTxn} onChange={(e) => setLimPerTxn(e.target.value)} required /></label>
          <label className="workspace-field"><span>{copy.ph2LimitDailyCapLabel}</span><input className="form-control" value={limDaily} onChange={(e) => setLimDaily(e.target.value)} required /></label>
          <label className="workspace-field"><span>{copy.ph2LimitReasonLabel}</span><input className="form-control" value={limReason} onChange={(e) => setLimReason(e.target.value)} required /></label>
        </form>
      </ModalDialog>

      {/* Invite Staff Modal */}
      <ModalDialog
        open={inviteDialogOpen}
        onClose={() => setInviteDialogOpen(false)}
        variant="standard"
        size="md"
        icon="person_add"
        title={copy.ph2InviteStaffBtn}
        closeLabel={copy.uiCancelBtn}
        footer={(
          <div className="nidhi-setup-wizard-nav">
            <ActionButton type="button" variant="ghost" size="sm" onClick={() => setInviteDialogOpen(false)}>{copy.uiCancelBtn}</ActionButton>
            <ActionButton type="submit" form="p2-invite-form" variant="primary-pill" size="sm" icon="send" disabled={busy}>{copy.ph2InviteStaffBtn}</ActionButton>
          </div>
        )}
      >
        <form
          id="p2-invite-form"
          className="nidhi-compact-form-grid nidhi-compact-form-grid--2"
          onSubmit={(e) => {
            e.preventDefault();
            void postPhase2(
              { action: 'inviteStaff', name: invName, username: invUsername, phone: invPhone, email: invEmail, role: invRole, branchId: invBranchId },
              (res) => {
                const d = res as { invitePath?: string; inviteCode?: string };
                setLastInviteResult(d.inviteCode ? `Invite generated cleanly (expiry 24h, path redacted in logs)` : 'Invited');
                setInviteDialogOpen(false);
              },
            );
          }}
        >
          <label className="workspace-field"><span>Staff Full Name</span><input className="form-control" value={invName} onChange={(e) => setInvName(e.target.value)} required /></label>
          <label className="workspace-field"><span>Username</span><input className="form-control" value={invUsername} onChange={(e) => setInvUsername(e.target.value)} required /></label>
          <label className="workspace-field"><span>Phone</span><input className="form-control" value={invPhone} onChange={(e) => setInvPhone(e.target.value)} required /></label>
          <label className="workspace-field"><span>Email</span><input type="email" className="form-control" value={invEmail} onChange={(e) => setInvEmail(e.target.value)} required /></label>
          <label className="workspace-field"><span>App Role</span>
            <select className="form-control" value={invRole} onChange={(e) => setInvRole(e.target.value as 'admin' | 'agent' | 'superadmin')}>
              <option value="admin">admin</option><option value="agent">agent</option><option value="superadmin">superadmin</option>
            </select>
          </label>
          <label className="workspace-field"><span>Assigned Branch</span>
            <select className="form-control" value={invBranchId} onChange={(e) => setInvBranchId(e.target.value)}>
              {sec05.branches.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
            </select>
          </label>
        </form>
      </ModalDialog>

      {/* Edit Staff Modal */}
      <ModalDialog
        open={Boolean(editStaffUser)}
        onClose={() => setEditStaffUser(null)}
        variant="standard"
        size="md"
        icon="manage_accounts"
        title={editStaffUser ? `${copy.ph2EditStaffTitle} · ${editStaffUser.name}` : copy.ph2EditStaffTitle}
        subtitle={editStaffUser ? editStaffUser.username : undefined}
        closeLabel={copy.uiCancelBtn}
        footer={editStaffUser ? (
          <div className="nidhi-setup-wizard-footer">
            <div className="ph1-action-row">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={busy}
                onClick={() => void postPhase2({ action: 'toggleStaffStatus', targetUserId: editStaffUser.id }, () => setEditStaffUser(null))}
              >
                {editStaffUser.status === 'active' ? 'Deactivate' : 'Activate'}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={busy}
                onClick={() => void postPhase2({ action: 'revokeStaffSession', targetUserId: editStaffUser.id }, () => setEditStaffUser(null))}
              >
                Revoke Sessions
              </button>
            </div>
            <div className="nidhi-setup-wizard-nav">
              <ActionButton type="button" variant="ghost" size="sm" onClick={() => setEditStaffUser(null)}>{copy.uiCancelBtn}</ActionButton>
              <ActionButton type="submit" form="p2-edit-staff-form" variant="primary-pill" size="sm" icon="save" disabled={busy}>Save</ActionButton>
            </div>
          </div>
        ) : undefined}
      >
        {editStaffUser && (
          <form
            id="p2-edit-staff-form"
            className="nidhi-compact-form-grid nidhi-compact-form-grid--2"
            onSubmit={(e) => {
              e.preventDefault();
              void postPhase2(
                { action: 'updateStaffRole', targetUserId: editStaffUser.id, role: editStaffRole, branchId: editStaffBranchId },
                () => setEditStaffUser(null),
              );
            }}
          >
            <label className="workspace-field"><span>App Role</span>
              <select className="form-control" value={editStaffRole} onChange={(e) => setEditStaffRole(e.target.value as 'admin' | 'agent' | 'superadmin')}>
                <option value="admin">admin</option><option value="agent">agent</option><option value="superadmin">superadmin</option>
              </select>
            </label>
            <label className="workspace-field"><span>Assigned Branch</span>
              <select className="form-control" value={editStaffBranchId} onChange={(e) => setEditStaffBranchId(e.target.value)}>
                {sec05.branches.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
              </select>
            </label>
          </form>
        )}
      </ModalDialog>

      {/* Grant / Edit Authority Modal */}
      <ModalDialog
        open={grantDialogOpen}
        onClose={() => setGrantDialogOpen(false)}
        variant="standard"
        size="md"
        icon="verified_user"
        title={copy.ph2GrantAuthorityBtn}
        closeLabel={copy.uiCancelBtn}
        footer={(
          <div className="nidhi-setup-wizard-nav">
            <ActionButton type="button" variant="ghost" size="sm" onClick={() => setGrantDialogOpen(false)}>{copy.uiCancelBtn}</ActionButton>
            <ActionButton type="submit" form="p2-grant-form" variant="primary-pill" size="sm" icon="save" disabled={busy}>{copy.ph2GrantAuthorityBtn}</ActionButton>
          </div>
        )}
      >
        <form
          id="p2-grant-form"
          className="nidhi-compact-form-grid nidhi-compact-form-grid--2"
          onSubmit={(e) => {
            e.preventDefault();
            void postPhase2(
              {
                action: 'grantAuthority',
                targetUserId: grantUserId,
                authorityRole: grantRole,
                branchId: grantBranch,
                reason: grantReason,
                ...(grantExpiry ? { expiresAt: new Date(`${grantExpiry}T23:59:59.000Z`).toISOString(), isDelegation: true } : {}),
              },
              () => setGrantDialogOpen(false),
            );
          }}
        >
          <label className="workspace-field"><span>Staff Member</span>
            <select className="form-control" value={grantUserId} onChange={(e) => setGrantUserId(e.target.value)}>
              {sec05.staff.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.username})</option>)}
            </select>
          </label>
          <label className="workspace-field"><span>Financial Capability</span>
            <select className="form-control" value={grantRole} onChange={(e) => setGrantRole(e.target.value as 'maker' | 'checker' | 'teller')}>
              <option value="maker">maker</option><option value="checker">checker</option><option value="teller">teller</option>
            </select>
          </label>
          <label className="workspace-field"><span>Branch Scope</span>
            <select className="form-control" value={grantBranch} onChange={(e) => setGrantBranch(e.target.value)}>
              {sec05.branches.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
              <option value="*">{copy.uiAllBranchesLabel}</option>
            </select>
          </label>
          <label className="workspace-field"><span>Delegation Expiry (optional)</span><input type="date" className="form-control" value={grantExpiry} onChange={(e) => setGrantExpiry(e.target.value)} /></label>
          <label className="workspace-field nidhi-field-span-all"><span>Reason</span><input className="form-control" value={grantReason} onChange={(e) => setGrantReason(e.target.value)} required /></label>
        </form>
      </ModalDialog>

      {/* Handover Tasks Modal */}
      <ModalDialog
        open={handoverDialogOpen}
        onClose={() => setHandoverDialogOpen(false)}
        variant="standard"
        size="md"
        icon="swap_horiz"
        title={copy.ph2HandoverTasksBtn}
        closeLabel={copy.uiCancelBtn}
        footer={(
          <div className="nidhi-setup-wizard-nav">
            <ActionButton type="button" variant="ghost" size="sm" onClick={() => setHandoverDialogOpen(false)}>{copy.uiCancelBtn}</ActionButton>
            <ActionButton type="submit" form="p2-handover-form" variant="primary-pill" size="sm" icon="swap_horiz" disabled={busy}>Reassign Pending Tasks</ActionButton>
          </div>
        )}
      >
        <form
          id="p2-handover-form"
          className="nidhi-compact-form-grid nidhi-compact-form-grid--2"
          onSubmit={(e) => {
            e.preventDefault();
            void postPhase2(
              { action: 'reassignTasks', fromUserId: handoverFrom, toUserId: handoverTo, reason: handoverReason },
              () => setHandoverDialogOpen(false),
            );
          }}
        >
          <label className="workspace-field"><span>From Staff</span>
            <select className="form-control" value={handoverFrom} onChange={(e) => setHandoverFrom(e.target.value)}>
              {sec05.staff.map((u) => <option key={u.id} value={u.id}>{u.username}</option>)}
            </select>
          </label>
          <label className="workspace-field"><span>To Successor</span>
            <select className="form-control" value={handoverTo} onChange={(e) => setHandoverTo(e.target.value)}>
              {sec05.staff.map((u) => <option key={u.id} value={u.id}>{u.username}</option>)}
            </select>
          </label>
          <label className="workspace-field nidhi-field-span-all"><span>Handover Reason</span><input className="form-control" value={handoverReason} onChange={(e) => setHandoverReason(e.target.value)} required /></label>
        </form>
      </ModalDialog>
    </div>
  );
}
