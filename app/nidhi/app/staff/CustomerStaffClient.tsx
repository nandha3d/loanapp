'use client';

import { useMemo, useState, useSyncExternalStore, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  ConfirmDialog,
  DashboardIllustration,
  DataTable,
  DetailLayout,
  Drawer,
  FilterBar,
  InlineNotice,
  MetricStrip,
  PageHeader,
  SectionTabs,
  StatusBadge,
  type DataColumn,
  type MetricItem,
} from '@/components/nidhi/ui';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_STAFF_API_PATH } from '@/lib/nidhi/edition';

type PendingRoleAssignment = {
  id: string;
  targetUserId: string;
  username: string;
  role: string;
  branchId: string;
  branchLabel: string;
  reason: string;
  requestedById: string;
};
type BranchOption = { id: string; name: string; code: string | null };
type StaffRow = {
  id: string;
  name: string;
  username: string;
  phone: string;
  email: string | null;
  role: string;
  status: string;
  branchId: string | null;
  branchLabel: string;
  hasPassword: boolean;
  reviewerTag: string | null;
};
type GrantRow = {
  id: string;
  username: string;
  role: string;
  branchLabel: string;
  expiresAt: string | null;
  revokedAt: string | null;
  reason: string;
  isDelegation: boolean;
  active: boolean;
};
type AuditRow = {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  actorUsername: string;
  createdAt: string;
};

type StaffTab = 'directory' | 'authority' | 'audit';

const subscribeToHydration = () => () => {};

export default function CustomerStaffClient({
  copy,
  roleLabels,
  language,
  currentUserId,
  activeBranchId,
  branches,
  staff,
  authorityGrants,
  pendingRoleAssignments = [],
  auditLogs,
}: {
  copy: typeof en.nidhi;
  roleLabels: typeof en.roles;
  language: string;
  currentUserId: string;
  activeBranchId: string;
  branches: BranchOption[];
  staff: StaffRow[];
  authorityGrants: GrantRow[];
  pendingRoleAssignments?: PendingRoleAssignment[];
  auditLogs: AuditRow[];
}) {
  const router = useRouter();
  const ready = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();
  const [activeTab, setActiveTab] = useState<StaffTab>('directory');
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [grantOpen, setGrantOpen] = useState(false);
  const [selectedStaff, setSelectedStaff] = useState<StaffRow | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: string;
    danger?: boolean;
    payload: Record<string, unknown>;
  } | null>(null);

  const filteredStaff = useMemo(() => {
    const q = query.trim().toLowerCase();
    return staff.filter((member) => {
      if (roleFilter !== 'all' && member.role !== roleFilter) return false;
      if (statusFilter !== 'all' && member.status !== statusFilter) return false;
      if (!q) return true;
      return (
        member.name.toLowerCase().includes(q) ||
        member.username.toLowerCase().includes(q) ||
        (member.email ?? '').toLowerCase().includes(q) ||
        member.phone.includes(q)
      );
    });
  }, [staff, query, roleFilter, statusFilter]);

  const activeFilterCount = (query.trim() ? 1 : 0) + (roleFilter !== 'all' ? 1 : 0) + (statusFilter !== 'all' ? 1 : 0);

  const roleName = (role: string) =>
    roleLabels[role as keyof typeof roleLabels] ?? role;

  const authorityName = (role: string | null) => {
    if (role === 'maker') return copy.customerMaker;
    if (role === 'checker') return copy.customerChecker;
    if (role === 'teller') return copy.customerTeller;
    return copy.customerNone;
  };

  async function sendCommand(payload: Record<string, unknown>, onSuccess?: () => void) {
    setBusy(true);
    setNotice(undefined);
    try {
      const res = await fetch(NIDHI_CUSTOMER_STAFF_API_PATH, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-branch-id': activeBranchId,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        if (payload.command === 'reassignPendingTasks') throw new Error(copy.readError);
        throw new Error(json?.error === 'NIDHI_LOCAL_INVITATION_EMAIL_REQUIRED'
          ? copy.customerInvitationSyntheticEmail : json?.error || copy.readError);
      }
      if (json?.data?.inviteSent === false) {
        setNotice({ error: true, message: copy.customerInvitationAwaitingDelivery });
      } else {
        const handoverMessage = payload.command === 'reassignPendingTasks'
          ? copy.customerTaskHandoverSaved
            .replace('{reviews}', numbers.format(json.data.reviewRequestsReassigned))
            .replace('{accounting}', numbers.format(json.data.accountingReassigned))
          : undefined;
        setNotice({
          error: false,
          message: handoverMessage ?? (json?.data?.inviteSent ? `${copy.customerInviteDispatched}: ${json.data.username}` : copy.dividendSaved),
        });
      }
      onSuccess?.();
      router.refresh();
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.readError });
    } finally {
      setBusy(false);
    }
  }

  function handleForm(event: FormEvent<HTMLFormElement>, build: (fd: FormData) => Record<string, unknown>, onSuccess?: () => void) {
    event.preventDefault();
    const form = event.currentTarget;
    void sendCommand(build(new FormData(form)), () => {
      form.reset();
      onSuccess?.();
    });
  }

  const eligibleAuthorityStaff = staff.filter((s) => s.status === 'active' && s.id !== currentUserId);
  const handoverRecipients = staff.filter((s) =>
    s.id !== selectedStaff?.id && s.branchId === activeBranchId && s.status === 'active' && s.reviewerTag === 'maker');
  const numbers = new Intl.NumberFormat(language);
  const dateFmt = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' });
  const activeStaffCount = staff.filter((s) => s.status === 'active').length;
  const activeGrantsCount = authorityGrants.filter((g) => g.active).length;

  const metrics: MetricItem[] = [
    { id: 'active-staff', label: copy.customerStatusActive, value: `${activeStaffCount} / ${staff.length}`, icon: 'badge' },
    { id: 'pending-invites', label: copy.reissueInviteBtn, value: staff.filter((s) => !s.hasPassword).length, icon: 'mark_email_unread' },
    { id: 'active-grants', label: copy.customerAuthorityGrantsTitle, value: activeGrantsCount, icon: 'verified_user' },
  ];

  const staffColumns: DataColumn<StaffRow>[] = [
    {
      key: 'name',
      label: copy.fullNameLabel,
      sortValue: (m) => m.name,
      render: (m) => (
        <div>
          <div className="workspace-cell-primary">{m.name}</div>
          <div className="workspace-cell-secondary">@{m.username} &middot; {m.phone}</div>
        </div>
      ),
    },
    { key: 'role', label: copy.roleLabel, sortValue: (m) => m.role, render: (m) => roleName(m.role) },
    { key: 'branch', label: copy.branch, sortValue: (m) => m.branchLabel, render: (m) => m.branchLabel },
    {
      key: 'authority',
      label: copy.reviewerTag,
      render: (m) => <StatusBadge status={m.reviewerTag ? 'PRIMARY' : 'NONE'} label={authorityName(m.reviewerTag)} />,
    },
    {
      key: 'status',
      label: copy.statusLabel,
      sortValue: (m) => m.status,
      render: (m) => (
        <StatusBadge
          status={m.status === 'active' ? 'ACTIVE' : 'SUSPENDED'}
          label={m.status === 'active' ? copy.customerStatusActive : copy.customerStatusInactive}
        />
      ),
    },
    {
      key: 'actions',
      label: copy.customerActionsLabel,
      render: (m) => (
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSelectedStaff(m)} disabled={!ready}>
          {copy.uiDetails}
        </button>
      ),
    },
  ];

  const grantColumns: DataColumn<GrantRow>[] = [
    { key: 'username', label: copy.customerStaffMemberLabel, sortValue: (g) => g.username, render: (g) => `@${g.username}` },
    { key: 'role', label: copy.authorityRoleLabel, render: (g) => authorityName(g.role) },
    { key: 'branch', label: copy.branch, render: (g) => g.branchLabel },
    { key: 'reason', label: copy.authorityReasonLabel, render: (g) => g.reason },
    {
      key: 'status',
      label: copy.statusLabel,
      render: (g) => (
        <StatusBadge
          status={g.active ? 'ACTIVE' : 'LOCKED'}
          label={g.active ? copy.customerStatusActive : copy.customerStatusInactive}
        />
      ),
    },
    {
      key: 'actions',
      label: copy.customerActionsLabel,
      render: (g) => g.active ? (
        <button
          type="button"
          className="btn btn-danger btn-sm"
          disabled={busy}
          onClick={() =>
            setConfirmAction({
              title: copy.revokeAuthorityBtn,
              message: `@${g.username} · ${authorityName(g.role)} (${g.branchLabel})`,
              danger: true,
              payload: { command: 'revokeFinancialAuthority', grantId: g.id, reason: copy.revokeAuthorityBtn },
            })
          }
        >
          {copy.revokeAuthorityBtn}
        </button>
      ) : <span className="workspace-cell-secondary">—</span>,
    },
  ];

  const auditColumns: DataColumn<AuditRow>[] = [
    { key: 'action', label: copy.customerAuditAction, sortValue: (l) => l.action, render: (l) => l.action },
    { key: 'actor', label: copy.customerAuditActor, sortValue: (l) => l.actorUsername, render: (l) => `@${l.actorUsername}` },
    { key: 'when', label: copy.customerAuditWhen, sortValue: (l) => l.createdAt, render: (l) => dateFmt.format(new Date(l.createdAt)) },
  ];

  return (
    <div className="workspace-stack">
      <PageHeader
        as="h1"
        variant="banner"
        size="sm"
        title={copy.customerNavStaff}
        subtitle={copy.customerAuthorityScopeNote}
        leading={<DashboardIllustration variant="kyc-checklist" size="sm" />}
        actions={<>
          <button type="button" className="btn btn-secondary" onClick={() => setGrantOpen(true)} disabled={!ready || eligibleAuthorityStaff.length === 0}>
            {copy.grantAuthorityBtn}
          </button>
          <button type="button" className="btn btn-primary" disabled={!ready} onClick={() => setInviteOpen(true)}>
            {copy.inviteStaffBtn}
          </button>
        </>}
      />

      {notice && <InlineNotice tone={notice.error ? 'danger' : 'success'} message={notice.message} />}

      <MetricStrip variant="wave-compact" size="sm" items={metrics} ariaLabel={copy.customerNavStaff} />

      <SectionTabs
        ariaLabel={copy.customerNavStaff}
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'directory', label: copy.customerStaffDirectory, count: staff.length, icon: 'badge' },
          { id: 'authority', label: copy.customerAuthorityGrantsTitle, count: activeGrantsCount, icon: 'verified_user' },
          { id: 'audit', label: copy.customerAuditHistoryTitle, count: auditLogs.length, icon: 'history' },
        ]}
      />

      {activeTab === 'directory' && (
        <section aria-labelledby="customer-staff-directory-title">
          <h2 id="customer-staff-directory-title" className="sr-only">{copy.customerStaffDirectory}</h2>
          <DataTable
            copy={copy}
            rows={filteredStaff}
            columns={staffColumns}
            rowKey={(m) => m.id}
            caption={copy.customerStaffDirectory}
            emptyTitle={copy.customerNoMatchingStaff}
            toolbar={
              <FilterBar
                copy={copy}
                search={query}
                onSearchChange={setQuery}
                searchPlaceholder={copy.search}
                activeFilterCount={activeFilterCount}
                onClear={() => {
                  setQuery('');
                  setRoleFilter('all');
                  setStatusFilter('all');
                }}
                selects={[
                  {
                    id: 'staff-role-filter',
                    label: copy.roleLabel,
                    value: roleFilter,
                    onChange: setRoleFilter,
                    options: [
                      { value: 'all', label: copy.customerAllRoles },
                      { value: 'superadmin', label: roleName('superadmin') },
                      { value: 'admin', label: roleName('admin') },
                      { value: 'agent', label: roleName('agent') },
                    ],
                  },
                  {
                    id: 'staff-status-filter',
                    label: copy.statusLabel,
                    value: statusFilter,
                    onChange: setStatusFilter,
                    options: [
                      { value: 'all', label: copy.customerAllStatuses },
                      { value: 'active', label: copy.customerStatusActive },
                      { value: 'inactive', label: copy.customerStatusInactive },
                    ],
                  },
                ]}
              />
            }
          />
        </section>
      )}

      {activeTab === 'authority' && (
        <section aria-labelledby="customer-authority-grants-title">
          <h2 id="customer-authority-grants-title" className="sr-only">{copy.customerAuthorityGrantsTitle}</h2>
          <DataTable
            copy={copy}
            rows={authorityGrants}
            columns={grantColumns}
            rowKey={(g) => g.id}
            caption={copy.customerAuthorityGrantsTitle}
            emptyTitle={copy.customerNoAuthorityGrants}
          />
          {pendingRoleAssignments.length > 0 && (
            <div className="card workspace-panel" style={{ marginTop: 16 }}>
              <div className="card-header">
                <h2>{copy.nidhiPendingRoleApprovalsTitle}</h2>
              </div>
              <div className="table-container">
                <table className="table">
                  <thead>
                    <tr>
                      <th>{copy.username}</th>
                      <th>{copy.roleLabel}</th>
                      <th>{copy.branch}</th>
                      <th>{copy.notesLabel}</th>
                      <th>{copy.customerActionsLabel}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pendingRoleAssignments.map((item) => (
                      <tr key={item.id}>
                        <td>@{item.username}</td>
                        <td>{roleName(item.role)}</td>
                        <td>{item.branchLabel}</td>
                        <td>{item.reason}</td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-primary"
                            disabled={busy}
                            onClick={() => void sendCommand({ command: 'approveStaffRoleAssignment', approvalId: item.id })}
                          >
                            {copy.nidhiApproveRoleAssignmentBtn}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {activeTab === 'audit' && (
        <section aria-labelledby="customer-staff-audit-title">
          <h2 id="customer-staff-audit-title" className="sr-only">{copy.customerAuditHistoryTitle}</h2>
          <DataTable
            copy={copy}
            rows={auditLogs}
            columns={auditColumns}
            rowKey={(l) => l.id}
            caption={copy.customerAuditHistoryTitle}
            emptyTitle={copy.customerNoAuditEvents}
          />
        </section>
      )}

      <Drawer
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title={copy.inviteStaffBtn}
        closeLabel={copy.uiClose}
      >
        <form
          className="workspace-form-grid"
          data-hydrated={ready ? '1' : '0'}
          onSubmit={(e) =>
            handleForm(
              e,
              (fd) => ({
                command: 'inviteStaff',
                name: String(fd.get('name') ?? '').trim(),
                username: String(fd.get('username') ?? '').trim(),
                phone: String(fd.get('phone') ?? '').trim(),
                email: String(fd.get('email') ?? '').trim(),
                role: String(fd.get('role') ?? 'admin'),
                branchId: activeBranchId,
              }),
              () => setInviteOpen(false),
            )
          }
        >
          <label className="workspace-field">
            <span>{copy.fullNameLabel}</span>
            <input name="name" className="form-control" required minLength={2} maxLength={80} />
          </label>
          <label className="workspace-field">
            <span>{copy.username}</span>
            <input name="username" className="form-control" required minLength={3} maxLength={40} />
          </label>
          <label className="workspace-field">
            <span>{copy.phoneLabel}</span>
            <input name="phone" className="form-control" required minLength={10} maxLength={15} />
          </label>
          <label className="workspace-field">
            <span>{copy.emailLabel}</span>
            <input name="email" type="email" className="form-control" required aria-describedby="nidhi-invite-email-help" />
            <small id="nidhi-invite-email-help">{copy.customerInvitationSyntheticEmail}</small>
          </label>
          <label className="workspace-field workspace-field--full">
            <span>{copy.roleLabel}</span>
            <select name="role" className="form-control" defaultValue="admin">
              <option value="admin">{roleName('admin')}</option>
              <option value="agent">{roleName('agent')}</option>
              <option value="superadmin">{roleName('superadmin')}</option>
            </select>
          </label>
          <div className="workspace-form-actions">
            <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
              {copy.inviteStaffBtn}
            </button>
          </div>
        </form>
      </Drawer>

      <Drawer
        open={grantOpen}
        onClose={() => setGrantOpen(false)}
        title={copy.grantAuthorityBtn}
        subtitle={copy.customerAuthorityScopeNote}
        closeLabel={copy.uiClose}
      >
        <form
          className="workspace-form-grid"
          onSubmit={(e) =>
            handleForm(
              e,
              (fd) => {
                const expiresAt = String(fd.get('expiresAt') ?? '').trim();
                return {
                  command: 'grantFinancialAuthority',
                  targetUserId: String(fd.get('targetUserId') ?? ''),
                  authorityRole: String(fd.get('authorityRole') ?? 'maker'),
                  branchId: String(fd.get('branchId') ?? ''),
                  reason: String(fd.get('reason') ?? '').trim(),
                  ...(expiresAt ? { expiresAt: new Date(expiresAt).toISOString(), isDelegation: true } : {}),
                };
              },
              () => setGrantOpen(false),
            )
          }
        >
          <label className="workspace-field workspace-field--full">
            <span>{copy.customerStaffMemberLabel}</span>
            <select name="targetUserId" className="form-control" required defaultValue="">
              <option value="" disabled>{copy.customerSelectStaff}</option>
              {eligibleAuthorityStaff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.username}) &middot; {roleName(s.role)}
                </option>
              ))}
            </select>
          </label>
          <label className="workspace-field">
            <span>{copy.authorityRoleLabel}</span>
            <select name="authorityRole" className="form-control" defaultValue="maker">
              <option value="maker">{copy.customerMaker}</option>
              <option value="checker">{copy.customerChecker}</option>
              <option value="teller">{copy.customerTeller}</option>
            </select>
          </label>
          <label className="workspace-field">
            <span>{copy.branch}</span>
            <select name="branchId" className="form-control" defaultValue={activeBranchId} required>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}{b.code ? ` (${b.code})` : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="workspace-field workspace-field--full">
            <span>{copy.delegationExpiryLabel}</span>
            <input name="expiresAt" type="datetime-local" className="form-control" />
          </label>
          <label className="workspace-field workspace-field--full">
            <span>{copy.authorityReasonLabel}</span>
            <input name="reason" className="form-control" required minLength={2} maxLength={200} />
          </label>
          <div className="workspace-form-actions">
            <button type="submit" className="btn btn-primary" disabled={busy || eligibleAuthorityStaff.length === 0}>
              {copy.grantAuthorityBtn}
            </button>
          </div>
        </form>
      </Drawer>

      <Drawer
        open={Boolean(selectedStaff)}
        onClose={() => setSelectedStaff(null)}
        title={selectedStaff?.name ?? ''}
        subtitle={selectedStaff ? `@${selectedStaff.username}` : undefined}
        closeLabel={copy.uiClose}
      >
        {selectedStaff && (
          <DetailLayout
            reference={`@${selectedStaff.username}`}
            title={selectedStaff.name}
            status={selectedStaff.status === 'active' ? 'ACTIVE' : 'SUSPENDED'}
            statusLabel={selectedStaff.status === 'active' ? copy.customerStatusActive : copy.customerStatusInactive}
            metadata={[
              { label: copy.roleLabel, value: roleName(selectedStaff.role) },
              { label: copy.branch, value: selectedStaff.branchLabel },
              { label: copy.phoneLabel, value: selectedStaff.phone },
              { label: copy.emailLabel, value: selectedStaff.email ?? '-' },
              { label: copy.reviewerTag, value: authorityName(selectedStaff.reviewerTag) },
            ]}
          >
            <form
              className="workspace-panel workspace-form-grid"
              onSubmit={(e) =>
                handleForm(
                  e,
                  (fd) => ({
                    command: 'updateStaffRole',
                    targetUserId: selectedStaff.id,
                    role: String(fd.get('role') ?? selectedStaff.role),
                    branchId: String(fd.get('branchId') ?? selectedStaff.branchId ?? activeBranchId),
                  }),
                  () => setSelectedStaff(null),
                )
              }
            >
              <label className="workspace-field">
                <span>{copy.roleLabel}</span>
                <select name="role" className="form-control" defaultValue={selectedStaff.role}>
                  <option value="superadmin">{roleName('superadmin')}</option>
                  <option value="admin">{roleName('admin')}</option>
                  <option value="agent">{roleName('agent')}</option>
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.branch}</span>
                <select name="branchId" className="form-control" defaultValue={selectedStaff.branchId ?? activeBranchId}>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </label>
              <div className="workspace-form-actions">
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {copy.updateRoleBtn}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={busy}
                  onClick={(e) => {
                    const form = e.currentTarget.closest('form');
                    if (!form) return;
                    const fd = new FormData(form);
                    void sendCommand(
                      {
                        command: 'proposeStaffRoleAssignment',
                        targetUserId: selectedStaff.id,
                        role: String(fd.get('role') ?? selectedStaff.role),
                        branchId: String(fd.get('branchId') ?? selectedStaff.branchId ?? activeBranchId),
                        reason: 'Superadmin role change proposal',
                      },
                      () => setSelectedStaff(null),
                    );
                  }}
                >
                  {copy.nidhiProposeRoleApprovalBtn}
                </button>
              </div>
            </form>

            {handoverRecipients.length > 0 && (
              <form
                method="post"
                className="workspace-panel workspace-form-grid"
                onSubmit={(event) => handleForm(event, (form) => ({
                  command: 'reassignPendingTasks',
                  fromUserId: selectedStaff.id,
                  toUserId: form.get('assigneeId'),
                  reason: form.get('handoverReason'),
                }), () => setSelectedStaff(null))}
              >
                <label className="workspace-field">
                  <span>{copy.customerAssignedToLabel}</span>
                  <select name="assigneeId" className="form-control" defaultValue="" required>
                    <option value="" disabled>{copy.customerNone}</option>
                    {handoverRecipients.map((recipient) => (
                      <option key={recipient.id} value={recipient.id}>{recipient.name} (@{recipient.username})</option>
                    ))}
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{copy.remarksLabel}</span>
                  <input name="handoverReason" className="form-control" required minLength={2} maxLength={200} />
                </label>
                <div className="workspace-form-actions">
                  <button type="submit" className="btn btn-secondary" disabled={busy || !ready}>
                    {copy.customerTaskHandover}
                  </button>
                </div>
              </form>
            )}
            <div className="workspace-row-actions">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busy || selectedStaff.status !== 'active'}
                onClick={() => void sendCommand({ command: 'reissueInvite', targetUserId: selectedStaff.id })}
              >
                {copy.reissueInviteBtn}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busy}
                onClick={() =>
                  setConfirmAction({
                    title: copy.customerRevokeSessionsBtn,
                    message: `${selectedStaff.name} (@${selectedStaff.username})`,
                    danger: true,
                    payload: { command: 'revokeSessions', targetUserId: selectedStaff.id },
                  })
                }
              >
                {copy.customerRevokeSessionsBtn}
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={busy || selectedStaff.id === currentUserId}
                onClick={() =>
                  setConfirmAction({
                    title: copy.toggleStatusBtn,
                    message: `${selectedStaff.name} (@${selectedStaff.username})`,
                    danger: selectedStaff.status === 'active',
                    payload: { command: 'toggleStaffStatus', targetUserId: selectedStaff.id },
                  })
                }
              >
                {copy.toggleStatusBtn}
              </button>
            </div>
          </DetailLayout>
        )}
      </Drawer>

      <ConfirmDialog
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        onConfirm={() => {
          if (!confirmAction) return;
          void sendCommand(confirmAction.payload, () => {
            setConfirmAction(null);
            setSelectedStaff(null);
          });
        }}
        title={confirmAction?.title ?? ''}
        message={confirmAction?.message ?? ''}
        confirmLabel={copy.uiConfirm}
        cancelLabel={copy.uiCancel}
        danger={confirmAction?.danger}
        busy={busy}
      />
    </div>
  );
}
