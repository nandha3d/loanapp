'use client';

import { useMemo, useState, useSyncExternalStore, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_STAFF_API_PATH } from '@/lib/nidhi/edition';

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
  auditLogs: AuditRow[];
}) {
  const router = useRouter();
  const ready = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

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

  const roleName = (role: string) =>
    roleLabels[role as keyof typeof roleLabels] ?? role;

  const authorityName = (role: string | null) => {
    if (role === 'maker') return copy.customerMaker;
    if (role === 'checker') return copy.customerChecker;
    if (role === 'teller') return copy.customerTeller;
    return copy.customerNone;
  };

  async function sendCommand(payload: Record<string, unknown>, resetForm?: HTMLFormElement) {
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
        throw new Error(json?.error === 'NIDHI_LOCAL_INVITATION_EMAIL_REQUIRED'
          ? copy.customerInvitationSyntheticEmail : json?.error || copy.readError);
      }
      if (json?.data?.inviteSent === false) {
        setNotice({ error: true, message: copy.customerInvitationAwaitingDelivery });
      } else {
        setNotice({
          error: false,
          message: json?.data?.inviteSent ? `${copy.customerInviteDispatched}: ${json.data.username}` : copy.dividendSaved,
        });
      }
      resetForm?.reset();
      router.refresh();
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.readError });
    } finally {
      setBusy(false);
    }
  }

  function handleForm(event: FormEvent<HTMLFormElement>, build: (fd: FormData) => Record<string, unknown>, resetOnSuccess = false) {
    event.preventDefault();
    const form = event.currentTarget;
    void sendCommand(build(new FormData(form)), resetOnSuccess ? form : undefined);
  }

  const eligibleAuthorityStaff = staff.filter((s) => s.status === 'active' && s.id !== currentUserId);
  const dateFmt = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <div className="workspace-stack">
      {notice && (
        <p className={notice.error ? 'workspace-alert workspace-alert--error' : 'workspace-alert workspace-alert--ok'} role="status">
          {notice.message}
        </p>
      )}

      <div className="workspace-grid-2">
        <section className="card workspace-panel" aria-labelledby="customer-invite-staff-title">
          <div className="card-header">
            <h2 id="customer-invite-staff-title">{copy.inviteStaffBtn}</h2>
          </div>
          <form
            className="workspace-form-grid"
            data-hydrated={ready ? '1' : '0'}
            onSubmit={(e) =>
              handleForm(
                e,
                (fd) => {
                  return {
                    command: 'inviteStaff',
                    name: String(fd.get('name') ?? '').trim(),
                    username: String(fd.get('username') ?? '').trim(),
                    phone: String(fd.get('phone') ?? '').trim(),
                    email: String(fd.get('email') ?? '').trim(),
                    role: String(fd.get('role') ?? 'admin'),
                    branchId: activeBranchId,
                  };
                },
                true,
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
            <label className="workspace-field">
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
        </section>

        <section className="card workspace-panel" aria-labelledby="customer-grant-authority-title">
          <div className="card-header">
            <h2 id="customer-grant-authority-title">{copy.grantAuthorityBtn}</h2>
          </div>
          <p className="workspace-muted">{copy.customerAuthorityScopeNote}</p>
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
                true,
              )
            }
          >
            <label className="workspace-field">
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
            <label className="workspace-field">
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
        </section>
      </div>

      <section className="card workspace-panel" aria-labelledby="customer-staff-directory-title">
        <div className="card-header workspace-section-header">
          <h2 id="customer-staff-directory-title">{copy.customerStaffDirectory}</h2>
          <div className="workspace-filters">
            <label className="workspace-filter">
              <span className="sr-only">{copy.search}</span>
              <input
                id="staff-search"
                name="query"
                type="search"
                className="form-control"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={copy.search}
                aria-label={copy.search}
              />
            </label>
            <label className="workspace-filter">
              <span className="sr-only">{copy.roleLabel}</span>
              <select id="staff-role-filter" name="roleFilter" className="form-control" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} aria-label={copy.roleLabel}>
                <option value="all">{copy.customerAllRoles}</option>
                <option value="superadmin">{roleName('superadmin')}</option>
                <option value="admin">{roleName('admin')}</option>
                <option value="agent">{roleName('agent')}</option>
              </select>
            </label>
            <label className="workspace-filter">
              <span className="sr-only">{copy.statusLabel}</span>
              <select id="staff-status-filter" name="statusFilter" className="form-control" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label={copy.statusLabel}>
                <option value="all">{copy.customerAllStatuses}</option>
                <option value="active">{copy.customerStatusActive}</option>
                <option value="inactive">{copy.customerStatusInactive}</option>
              </select>
            </label>
          </div>
        </div>
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>{copy.fullNameLabel}</th>
                <th>{copy.roleLabel}</th>
                <th>{copy.branch}</th>
                <th>{copy.reviewerTag}</th>
                <th>{copy.statusLabel}</th>
                <th>{copy.customerActionsLabel}</th>
              </tr>
            </thead>
            <tbody>
              {filteredStaff.length === 0 ? (
                <tr>
                  <td colSpan={6}>{copy.customerNoMatchingStaff}</td>
                </tr>
              ) : filteredStaff.map((member) => (
                <tr key={member.id}>
                  <td>
                    <div className="workspace-cell-primary">{member.name}</div>
                    <div className="workspace-cell-secondary">@{member.username} &middot; {member.phone}</div>
                  </td>
                  <td>{roleName(member.role)}</td>
                  <td>{member.branchLabel}</td>
                  <td>
                    <span className="badge badge-pending">{authorityName(member.reviewerTag)}</span>
                  </td>
                  <td>
                    <span className={`badge ${member.status === 'active' ? 'badge-approved' : 'badge-rejected'}`}>
                      {member.status === 'active' ? copy.customerStatusActive : copy.customerStatusInactive}
                    </span>
                  </td>
                  <td>
                    <div className="workspace-row-actions">
                      <form
                        className="workspace-inline-form"
                        onSubmit={(e) =>
                          handleForm(e, (fd) => ({
                            command: 'updateStaffRole',
                            targetUserId: member.id,
                            role: String(fd.get('role') ?? member.role),
                            branchId: String(fd.get('branchId') ?? member.branchId ?? activeBranchId),
                          }))
                        }
                      >
                        <select name="role" className="form-control" defaultValue={member.role} aria-label={`${copy.roleLabel}: ${member.username}`}>
                          <option value="superadmin">{roleName('superadmin')}</option>
                          <option value="admin">{roleName('admin')}</option>
                          <option value="agent">{roleName('agent')}</option>
                        </select>
                        <select name="branchId" className="form-control" defaultValue={member.branchId ?? activeBranchId} aria-label={`${copy.branch}: ${member.username}`}>
                          {branches.map((b) => (
                            <option key={b.id} value={b.id}>{b.code ?? b.name}</option>
                          ))}
                        </select>
                        <button type="submit" className="btn btn-secondary btn-sm" disabled={busy}>
                          {copy.updateRoleBtn}
                        </button>
                      </form>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={busy || member.id === currentUserId}
                        onClick={() => void sendCommand({ command: 'toggleStaffStatus', targetUserId: member.id })}
                      >
                        {copy.toggleStatusBtn}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={busy || member.status !== 'active'}
                        onClick={() => void sendCommand({ command: 'reissueInvite', targetUserId: member.id })}
                      >
                        {copy.reissueInviteBtn}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={busy}
                        onClick={() => void sendCommand({ command: 'revokeSessions', targetUserId: member.id })}
                      >
                        {copy.customerRevokeSessionsBtn}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card workspace-panel" aria-labelledby="customer-authority-grants-title">
        <div className="card-header">
          <h2 id="customer-authority-grants-title">{copy.customerAuthorityGrantsTitle}</h2>
        </div>
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>{copy.customerStaffMemberLabel}</th>
                <th>{copy.authorityRoleLabel}</th>
                <th>{copy.branch}</th>
                <th>{copy.authorityReasonLabel}</th>
                <th>{copy.statusLabel}</th>
                <th>{copy.customerActionsLabel}</th>
              </tr>
            </thead>
            <tbody>
              {authorityGrants.length === 0 ? (
                <tr><td colSpan={6}>{copy.customerNoAuthorityGrants}</td></tr>
              ) : authorityGrants.map((grant) => (
                <tr key={grant.id}>
                  <td>@{grant.username}</td>
                  <td>{authorityName(grant.role)}</td>
                  <td>{grant.branchLabel}</td>
                  <td>{grant.reason}</td>
                  <td>
                    <span className={`badge ${grant.active ? 'badge-approved' : 'badge-rejected'}`}>
                      {grant.active ? copy.customerStatusActive : copy.customerStatusInactive}
                    </span>
                  </td>
                  <td>
                    {grant.active && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={busy}
                        onClick={() =>
                          void sendCommand({
                            command: 'revokeFinancialAuthority',
                            grantId: grant.id,
                            reason: copy.revokeAuthorityBtn,
                          })
                        }
                      >
                        {copy.revokeAuthorityBtn}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card workspace-panel" aria-labelledby="customer-staff-audit-title">
        <div className="card-header">
          <h2 id="customer-staff-audit-title">{copy.customerAuditHistoryTitle}</h2>
        </div>
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>{copy.customerAuditAction}</th>
                <th>{copy.customerAuditActor}</th>
                <th>{copy.customerAuditWhen}</th>
              </tr>
            </thead>
            <tbody>
              {auditLogs.length === 0 ? (
                <tr><td colSpan={3}>{copy.customerNoAuditEvents}</td></tr>
              ) : auditLogs.map((log) => (
                <tr key={log.id}>
                  <td>{log.action}</td>
                  <td>@{log.actorUsername}</td>
                  <td>{dateFmt.format(new Date(log.createdAt))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
