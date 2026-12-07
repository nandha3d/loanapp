'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { en } from '@/i18n/en';
import { NIDHI_STAFF_COMMAND_PATH } from '@/lib/nidhi/edition';

type BranchOption = { id: string; name: string; code: string | null };
type StaffOption = { id: string; username: string; name: string; role: string; branchId: string | null; status: string };

export default function StaffWork({
  copy,
  branches,
  staff,
}: {
  copy: typeof en.nidhi;
  branches: BranchOption[];
  staff: StaffOption[];
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();

  async function submit(event: FormEvent<HTMLFormElement>, build: (fd: FormData) => object) {
    event.preventDefault();
    const form = event.currentTarget;
    setPending(true);
    setNotice(undefined);
    try {
      const res = await fetch(NIDHI_STAFF_COMMAND_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(build(new FormData(form))),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) throw new Error(payload?.error || copy.readError);
      const data = payload?.data;
      const msg = data?.inviteCode
        ? `${copy.inviteIssuedNotice}: ${data.username} | ${data.inviteCode} (${data.invitePath})`
        : data?.role
          ? `${data.role}`
          : data?.status
            ? `${data.status}`
            : copy.dividendSaved;
      setNotice({ error: false, message: msg });
      if (data?.inviteCode) form.reset();
      router.refresh();
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.readError });
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="card nidhi-policy-list" aria-labelledby="nidhi-staff-work-title">
      <div className="card-header">
        <h2 id="nidhi-staff-work-title">{copy.staffManagement}</h2>
      </div>
      {notice && (
        <p className={notice.error ? 'nidhi-error' : 'nidhi-status'} role="status">
          {notice.message}
        </p>
      )}
      <div className="nidhi-work-grid">
        <form
          className="nidhi-form-card"
          onSubmit={(e) =>
            submit(e, (fd) => {
              const email = String(fd.get('email') ?? '').trim();
              return {
                command: 'inviteStaff',
                name: String(fd.get('name') ?? '').trim(),
                username: String(fd.get('username') ?? '').trim(),
                phone: String(fd.get('phone') ?? '').trim(),
                ...(email ? { email } : {}),
                role: String(fd.get('role') ?? 'admin'),
                branchId: String(fd.get('branchId') ?? ''),
              };
            })
          }
        >
          <h3>{copy.inviteStaffBtn}</h3>
          <label className="nidhi-field">
            <span>{copy.fullNameLabel}</span>
            <input name="name" className="form-control" required />
          </label>
          <label className="nidhi-field">
            <span>{copy.username}</span>
            <input name="username" className="form-control" required />
          </label>
          <label className="nidhi-field">
            <span>{copy.phoneLabel}</span>
            <input name="phone" className="form-control" required />
          </label>
          <label className="nidhi-field">
            <span>{copy.emailLabel}</span>
            <input name="email" type="email" className="form-control" />
          </label>
          <label className="nidhi-field">
            <span>{copy.roleLabel}</span>
            <select name="role" className="form-control" defaultValue="admin">
              <option value="admin">admin</option>
              <option value="agent">agent</option>
              <option value="superadmin">superadmin</option>
            </select>
          </label>
          <label className="nidhi-field">
            <span>{copy.branch}</span>
            <select name="branchId" className="form-control" required>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="btn btn-primary" disabled={pending}>
            {copy.inviteStaffBtn}
          </button>
        </form>

        <form
          className="nidhi-form-card"
          onSubmit={(e) =>
            submit(e, (fd) => ({
              command: 'updateStaffRole',
              targetUserId: String(fd.get('targetUserId') ?? ''),
              role: String(fd.get('role') ?? 'admin'),
              branchId: String(fd.get('branchId') ?? ''),
            }))
          }
        >
          <h3>{copy.updateRoleBtn}</h3>
          <label className="nidhi-field">
            <span>{copy.username}</span>
            <select name="targetUserId" className="form-control" required>
              {staff.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.username} ({u.role})
                </option>
              ))}
            </select>
          </label>
          <label className="nidhi-field">
            <span>{copy.roleLabel}</span>
            <select name="role" className="form-control" defaultValue="admin">
              <option value="admin">admin</option>
              <option value="agent">agent</option>
              <option value="superadmin">superadmin</option>
            </select>
          </label>
          <label className="nidhi-field">
            <span>{copy.branch}</span>
            <select name="branchId" className="form-control" required>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="btn btn-secondary" disabled={pending}>
            {copy.updateRoleBtn}
          </button>
        </form>

        <form
          className="nidhi-form-card"
          onSubmit={(e) =>
            submit(e, (fd) => ({
              command: 'reissueInvite',
              targetUserId: String(fd.get('targetUserId') ?? ''),
            }))
          }
        >
          <h3>{copy.reissueInviteBtn}</h3>
          <label className="nidhi-field">
            <span>{copy.username}</span>
            <select name="targetUserId" className="form-control" required>
              {staff.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.username} ({u.status})
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="btn btn-secondary" disabled={pending}>
            {copy.reissueInviteBtn}
          </button>
        </form>

        <form
          className="nidhi-form-card"
          onSubmit={(e) =>
            submit(e, (fd) => ({
              command: 'toggleStaffStatus',
              targetUserId: String(fd.get('targetUserId') ?? ''),
            }))
          }
        >
          <h3>{copy.toggleStatusBtn}</h3>
          <label className="nidhi-field">
            <span>{copy.username}</span>
            <select name="targetUserId" className="form-control" required>
              {staff.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.username} ({u.status})
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="btn btn-secondary" disabled={pending}>
            {copy.toggleStatusBtn}
          </button>
        </form>
      </div>
    </section>
  );
}
