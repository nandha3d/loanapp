'use client';

import { useState, type FormEvent } from 'react';
import { signOut } from 'next-auth/react';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_PROFILE_API_PATH, NIDHI_LOGIN_PATH } from '@/lib/nidhi/edition';

type ProfileData = {
  user: {
    id: string;
    name: string;
    username: string;
    email: string | null;
    phone: string;
    role: string;
  };
  activeBranch: { id: string; name: string; code: string | null };
  financialAuthority: { reviewerRole: 'maker' | 'checker' | null; isTeller: boolean };
  activeGrants: {
    id: string;
    role: string;
    branchId: string;
    expiresAt: string | null;
    reason: string;
    isDelegation: boolean;
  }[];
};

export default function CustomerProfileClient({
  copy,
  roleLabels,
  language,
  activeBranchId,
  profile,
}: {
  copy: typeof en.nidhi;
  roleLabels: typeof en.roles;
  language: string;
  activeBranchId: string;
  profile: ProfileData;
}) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const roleText = roleLabels[profile.user.role as keyof typeof roleLabels] ?? profile.user.role;
  const authorityParts = [
    profile.financialAuthority.reviewerRole === 'maker'
      ? copy.customerMaker
      : profile.financialAuthority.reviewerRole === 'checker'
        ? copy.customerChecker
        : null,
    profile.financialAuthority.isTeller ? copy.customerTeller : null,
  ].filter(Boolean);

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (newPassword !== confirmPassword) {
      setNotice({ error: true, message: copy.customerPasswordMismatch });
      return;
    }
    setBusy(true);
    setNotice(undefined);
    try {
      const res = await fetch(NIDHI_CUSTOMER_PROFILE_API_PATH, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-branch-id': activeBranchId,
        },
        body: JSON.stringify({
          command: 'changePassword',
          currentPassword,
          newPassword,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || copy.readError);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setNotice({ error: false, message: copy.resetSuccessNotice });
      await signOut({ redirectTo: NIDHI_LOGIN_PATH });
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.readError });
    } finally {
      setBusy(false);
    }
  }

  async function handleRevokeSessions() {
    setBusy(true);
    setNotice(undefined);
    try {
      const res = await fetch(NIDHI_CUSTOMER_PROFILE_API_PATH, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-branch-id': activeBranchId,
        },
        body: JSON.stringify({ command: 'revokeSessions' }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || copy.readError);
      setNotice({ error: false, message: copy.customerSessionsRevoked });
      await signOut({ redirectTo: NIDHI_LOGIN_PATH });
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.readError });
    } finally {
      setBusy(false);
    }
  }

  const dateFmt = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <div className="workspace-stack">
      {notice && (
        <p className={notice.error ? 'workspace-alert workspace-alert--error' : 'workspace-alert workspace-alert--ok'} role="status">
          {notice.message}
        </p>
      )}

      <div className="workspace-grid-2">
        <section className="card workspace-panel" aria-labelledby="customer-profile-identity-title">
          <div className="card-header">
            <h2 id="customer-profile-identity-title">{copy.customerProfileIdentityTitle}</h2>
          </div>
          <dl className="workspace-kv-list">
            <div><dt>{copy.fullNameLabel}</dt><dd>{profile.user.name}</dd></div>
            <div><dt>{copy.username}</dt><dd>@{profile.user.username}</dd></div>
            <div><dt>{copy.phoneLabel}</dt><dd>{profile.user.phone}</dd></div>
            <div><dt>{copy.emailLabel}</dt><dd>{profile.user.email ?? '-'}</dd></div>
            <div><dt>{copy.roleLabel}</dt><dd>{roleText}</dd></div>
            <div><dt>{copy.branch}</dt><dd>{profile.activeBranch.name}{profile.activeBranch.code ? ` (${profile.activeBranch.code})` : ''}</dd></div>
            <div>
              <dt>{copy.authorityRoleLabel}</dt>
              <dd>{authorityParts.length > 0 ? authorityParts.join(' · ') : copy.customerNone}</dd>
            </div>
          </dl>
          <div className="workspace-form-actions">
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void handleRevokeSessions()}>
              {copy.customerRevokeOwnSessionsBtn}
            </button>
          </div>
        </section>

        <section className="card workspace-panel" aria-labelledby="customer-change-password-title">
          <div className="card-header">
            <h2 id="customer-change-password-title">{copy.customerChangePasswordTitle}</h2>
          </div>
          <form className="workspace-form-grid" onSubmit={(e) => void handlePasswordSubmit(e)}>
            <label className="workspace-field workspace-field--full">
              <span>{copy.customerCurrentPasswordLabel}</span>
              <input
                type="password"
                className="form-control"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
            </label>
            <label className="workspace-field">
              <span>{copy.newPasswordLabel}</span>
              <input
                type="password"
                className="form-control"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={8}
                autoComplete="new-password"
              />
            </label>
            <label className="workspace-field">
              <span>{copy.customerConfirmPasswordLabel}</span>
              <input
                type="password"
                className="form-control"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                minLength={8}
                autoComplete="new-password"
              />
            </label>
            <div className="workspace-form-actions">
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {copy.resetPasswordBtn}
              </button>
            </div>
          </form>
        </section>
      </div>

      <section className="card workspace-panel" aria-labelledby="customer-own-grants-title">
        <div className="card-header">
          <h2 id="customer-own-grants-title">{copy.customerAuthorityGrantsTitle}</h2>
        </div>
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>{copy.authorityRoleLabel}</th>
                <th>{copy.authorityReasonLabel}</th>
                <th>{copy.delegationExpiryLabel}</th>
              </tr>
            </thead>
            <tbody>
              {profile.activeGrants.length === 0 ? (
                <tr><td colSpan={3}>{copy.customerNoAuthorityGrants}</td></tr>
              ) : profile.activeGrants.map((grant) => (
                <tr key={grant.id}>
                  <td>{grant.role === 'maker' ? copy.customerMaker : grant.role === 'checker' ? copy.customerChecker : copy.customerTeller}</td>
                  <td>{grant.reason}</td>
                  <td>{grant.expiresAt ? dateFmt.format(new Date(grant.expiresAt)) : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
