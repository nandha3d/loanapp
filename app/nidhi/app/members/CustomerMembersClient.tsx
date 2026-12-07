'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_MEMBERS_API_PATH } from '@/lib/nidhi/edition';

type MemberRow = {
  id: string;
  memberNumber: string;
  membershipStatus: string;
  joinedAt: string | null;
  customerId: string;
  customerCode: string;
  name: string;
  maskedPhone: string;
  kycStatus: string;
  nomineeCount: number;
  depositCount: number;
  loanCount: number;
  shareCount: number;
};

type CandidateCustomer = {
  id: string;
  customerCode: string;
  name: string;
  kycStatus: string;
};

type ShareTerms = {
  id: string;
  nominalValue: string;
  minimumFdShares: number;
  minimumRdShares: number;
  minimumAge: number;
} | null;

export default function CustomerMembersClient({
  copy,
  language,
  activeBranchId,
  reviewerRole,
  shareTerms,
  candidateCustomers,
  members,
}: {
  copy: typeof en.nidhi;
  language: string;
  activeBranchId: string;
  reviewerRole: 'maker' | 'checker' | null;
  shareTerms: ShareTerms;
  candidateCustomers: CandidateCustomer[];
  members: MemberRow[];
}) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();

  const numbers = new Intl.NumberFormat(language);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return members.filter((m) => {
      if (statusFilter !== 'all' && m.membershipStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        m.memberNumber.toLowerCase().includes(q) ||
        m.name.toLowerCase().includes(q) ||
        m.customerCode.toLowerCase().includes(q)
      );
    });
  }, [members, query, statusFilter]);

  async function submitApplication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fd = new FormData(form);
    setBusy(true);
    setNotice(undefined);
    try {
      const res = await fetch(NIDHI_CUSTOMER_MEMBERS_API_PATH, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-branch-id': activeBranchId,
        },
        body: JSON.stringify({
          command: 'submitMembership',
          customerId: String(fd.get('customerId') ?? ''),
          memberNumber: String(fd.get('memberNumber') ?? '').trim(),
          dateOfBirth: String(fd.get('dateOfBirth') ?? ''),
          evidenceHash: String(fd.get('evidenceHash') ?? '').trim(),
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || copy.readError);
      setNotice({ error: false, message: copy.dividendSaved });
      form.reset();
      router.refresh();
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.readError });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="workspace-stack">
      {notice && (
        <p className={notice.error ? 'workspace-alert workspace-alert--error' : 'workspace-alert workspace-alert--ok'} role="status">
          {notice.message}
        </p>
      )}

      {shareTerms && (
        <section className="workspace-metrics" aria-label={copy.membership}>
          <article className="card workspace-metric">
            <span className="material-icons-outlined" aria-hidden="true">groups</span>
            <div><h2 className="stat-label">{copy.members}</h2><p className="stat-value">{numbers.format(members.length)}</p></div>
          </article>
          <article className="card workspace-metric">
            <span className="material-icons-outlined" aria-hidden="true">payments</span>
            <div><h2 className="stat-label">{copy.customerShareNominalValue}</h2><p className="stat-value">{shareTerms.nominalValue}</p></div>
          </article>
          <article className="card workspace-metric">
            <span className="material-icons-outlined" aria-hidden="true">savings</span>
            <div><h2 className="stat-label">{copy.customerMinFdShares}</h2><p className="stat-value">{numbers.format(shareTerms.minimumFdShares)}</p></div>
          </article>
          <article className="card workspace-metric">
            <span className="material-icons-outlined" aria-hidden="true">calendar_month</span>
            <div><h2 className="stat-label">{copy.customerMinRdShares}</h2><p className="stat-value">{numbers.format(shareTerms.minimumRdShares)}</p></div>
          </article>
        </section>
      )}

      <section className="card workspace-panel" aria-labelledby="customer-new-member-title">
        <div className="card-header">
          <h2 id="customer-new-member-title">{copy.customerNewMemberTitle}</h2>
        </div>
        {reviewerRole === 'maker' ? (
          candidateCustomers.length === 0 ? (
            <p className="workspace-muted">{copy.customerNoCandidateCustomers}</p>
          ) : (
            <form className="workspace-form-grid" onSubmit={(e) => void submitApplication(e)}>
              <label className="workspace-field">
                <span>{copy.customerSelectCustomerLabel}</span>
                <select name="customerId" className="form-control" required defaultValue="">
                  <option value="" disabled>{copy.customerSelectCustomerLabel}</option>
                  {candidateCustomers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.customerCode}) &middot; {c.kycStatus}
                    </option>
                  ))}
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.memberNumber}</span>
                <input name="memberNumber" className="form-control" required minLength={3} maxLength={40} />
              </label>
              <label className="workspace-field">
                <span>{copy.customerDobLabel}</span>
                <input name="dateOfBirth" type="date" className="form-control" required />
              </label>
              <label className="workspace-field">
                <span>{copy.approvalHash}</span>
                <input name="evidenceHash" className="form-control" required minLength={64} maxLength={64} pattern="[a-fA-F0-9]{64}" />
              </label>
              <div className="workspace-form-actions">
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {copy.customerSubmitMemberBtn}
                </button>
              </div>
            </form>
          )
        ) : (
          <p className="workspace-muted">{copy.customerMakerRequiredNote}</p>
        )}
      </section>

      <section className="card workspace-panel" aria-labelledby="customer-members-directory-title">
        <div className="card-header">
          <h2 id="customer-members-directory-title">{copy.members}</h2>
          <div className="workspace-filters">
            <label className="workspace-filter">
              <span>{copy.search}</span>
              <input
                type="search"
                className="form-control"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={copy.search}
              />
            </label>
            <label className="workspace-filter">
              <span>{copy.statusLabel}</span>
              <select className="form-control" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="all">{copy.customerAllStatuses}</option>
                <option value="approved">{copy.policyApproved}</option>
                <option value="verification_pending">{copy.policyPending}</option>
              </select>
            </label>
          </div>
        </div>
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>{copy.memberNumber}</th>
                <th>{copy.fullNameLabel}</th>
                <th>{copy.phoneLabel}</th>
                <th>{copy.kycVerified}</th>
                <th>{copy.membership}</th>
                <th>{copy.shares}</th>
                <th>{copy.deposits}</th>
                <th>{copy.securedLoansWorkbench}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={8}>{copy.noMembers}</td></tr>
              ) : filtered.map((m) => (
                <tr key={m.id}>
                  <td>{m.memberNumber}</td>
                  <td>
                    <div className="workspace-cell-primary">{m.name}</div>
                    <div className="workspace-cell-secondary">{m.customerCode} &middot; {numbers.format(m.nomineeCount)}</div>
                  </td>
                  <td>{m.maskedPhone}</td>
                  <td>
                    <span className={`badge ${m.kycStatus === 'verified' ? 'badge-approved' : 'badge-pending'}`}>
                      {m.kycStatus === 'verified' ? copy.kycVerified : copy.kycPending}
                    </span>
                  </td>
                  <td>
                    <span className={`badge ${m.membershipStatus === 'approved' ? 'badge-approved' : 'badge-pending'}`}>
                      {m.membershipStatus === 'approved' ? copy.policyApproved : copy.policyPending}
                    </span>
                  </td>
                  <td>{numbers.format(m.shareCount)}</td>
                  <td>{numbers.format(m.depositCount)}</td>
                  <td>{numbers.format(m.loanCount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
