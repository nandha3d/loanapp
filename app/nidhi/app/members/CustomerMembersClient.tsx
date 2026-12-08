'use client';

import { useMemo, useState, useSyncExternalStore, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import CustomerPolicyDecisionPanel from '@/components/nidhi/CustomerPolicyDecisionPanel';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_MEMBERS_API_PATH } from '@/lib/nidhi/edition';

const subscribeToHydration = () => () => {};

type MemberRow = {
  id: string;
  memberNumber: string;
  membershipStatus: string;
  dateOfBirth: string;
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

type PolicyDecisionOption = {
  id: string;
  command: string;
  subjectRef: string;
  status: string;
  consumed: boolean;
  evaluatedAt: string;
};

type NomineeRow = {
  id: string;
  memberProfileId: string;
  revision: string;
  nomineeNumber: number;
  nomineeRef: string;
  relationship: string;
  sharePct: string;
  effectiveFrom: string;
  verified: boolean;
};

type MemberDetail = {
  id: string;
  memberNumber: string;
  membershipStatus: string;
  dateOfBirth: string;
  joinedAt: string | null;
  customerCode: string;
  name: string;
  maskedPhone: string;
  kycStatus: string;
  nominees: {
    id: string;
    revision: string;
    nomineeNumber: number;
    nomineeRef: string;
    relationship: string;
    sharePct: string;
    effectiveFrom: string;
    verified: boolean;
  }[];
  allotments: {
    id: string;
    certificateNo: string;
    shareCount: number;
    paidAmount: string;
    allotmentDate: string;
  }[];
  deposits: {
    id: string;
    accountNumber: string;
    kind: string;
    status: string;
    contractedAmount: string;
  }[];
  loans: {
    id: string;
    loanCode: string;
    status: string;
    principal: string;
    outstandingPrincipal: string;
  }[];
};

export default function CustomerMembersClient({
  copy,
  language,
  activeBranchId,
  businessDate,
  reviewerRole,
  shareTerms,
  candidateCustomers,
  policyDecisions,
  nominees,
  members,
}: {
  copy: typeof en.nidhi;
  language: string;
  activeBranchId: string;
  businessDate: string;
  reviewerRole: 'maker' | 'checker' | null;
  shareTerms: ShareTerms;
  candidateCustomers: CandidateCustomer[];
  policyDecisions: PolicyDecisionOption[];
  nominees: NomineeRow[];
  members: MemberRow[];
}) {
  const router = useRouter();
  const ready = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();
  const [selectedDetail, setSelectedDetail] = useState<MemberDetail | null>(null);
  const [decisionKind, setDecisionKind] = useState<'admitMember' | 'verifyNominees' | 'exitMembership'>('admitMember');
  const [decisionMemberId, setDecisionMemberId] = useState(members[0]?.id ?? '');
  const [decisionRevision, setDecisionRevision] = useState(nominees[0]?.revision ?? 'rev-01');
  const [exitKey, setExitKey] = useState('exit-req-01');
  const [exitEvidenceHash, setExitEvidenceHash] = useState('c'.repeat(64));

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

  const activeDecisions = useMemo(
    () => policyDecisions.filter((d) => !d.consumed && d.status === 'ALLOW'),
    [policyDecisions],
  );

  async function sendMemberCommand(payload: Record<string, unknown>, onSuccess?: (data: unknown) => void) {
    setBusy(true);
    setNotice(undefined);
    try {
      const res = await fetch(NIDHI_CUSTOMER_MEMBERS_API_PATH, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-branch-id': activeBranchId,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || copy.readError);
      onSuccess?.(json?.data);
      if (payload.command !== 'getMemberDetail') {
        setNotice({ error: false, message: copy.dividendSaved });
        router.refresh();
      }
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.readError });
    } finally {
      setBusy(false);
    }
  }

  async function submitApplication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fd = new FormData(form);
    await sendMemberCommand(
      {
        command: 'submitMembership',
        customerId: String(fd.get('customerId') ?? ''),
        memberNumber: String(fd.get('memberNumber') ?? '').trim(),
        dateOfBirth: String(fd.get('dateOfBirth') ?? ''),
        evidenceHash: String(fd.get('evidenceHash') ?? '').trim(),
      },
      () => form.reset(),
    );
  }

  async function submitNomineeProposal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fd = new FormData(form);
    const minor = fd.get('minor') === 'true';
    const guardianRef = String(fd.get('guardianRef') ?? '').trim();
    await sendMemberCommand(
      {
        command: 'proposeNominees',
        memberProfileId: String(fd.get('memberProfileId') ?? ''),
        revision: String(fd.get('revision') ?? '').trim(),
        effectiveFrom: String(fd.get('effectiveFrom') ?? businessDate),
        evidenceHash: String(fd.get('evidenceHash') ?? '').trim(),
        nominees: [
          {
            nomineeRef: String(fd.get('nomineeRef') ?? '').trim(),
            relationship: String(fd.get('relationship') ?? '').trim(),
            sharePct: String(fd.get('sharePct') ?? '100.00').trim(),
            minor,
            ...(minor && guardianRef ? { guardianRef } : {}),
          },
        ],
      },
      () => form.reset(),
    );
  }

  async function submitVerifyNominees(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    await sendMemberCommand({
      command: 'verifyNominees',
      memberProfileId: String(fd.get('memberProfileId') ?? ''),
      revision: String(fd.get('revision') ?? '').trim(),
      decisionId: String(fd.get('decisionId') ?? ''),
    });
  }

  async function submitMemberExit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    await sendMemberCommand({
      command: 'executeMemberExit',
      memberProfileId: String(fd.get('memberProfileId') ?? ''),
      requestKey: String(fd.get('requestKey') ?? '').trim(),
      exitType: String(fd.get('exitType') ?? 'VOLUNTARY_EXIT'),
      evidenceHash: String(fd.get('evidenceHash') ?? '').trim(),
      decisionId: String(fd.get('decisionId') ?? ''),
    });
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

      <div className="workspace-grid-2">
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
                  <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                    {copy.customerSubmitMemberBtn}
                  </button>
                </div>
              </form>
            )
          ) : (
            <p className="workspace-muted">{copy.customerMakerRequiredNote}</p>
          )}
        </section>

        {reviewerRole === 'maker' && (
          <section className="card workspace-panel" aria-labelledby="customer-member-policy-decision-title">
            <div className="card-header">
              <h2 id="customer-member-policy-decision-title">{copy.customerPolicyDecisionSection}</h2>
            </div>
            <div className="workspace-form-grid">
              <label className="workspace-field">
                <span>{copy.customerCommandLabel}</span>
                <select
                  name="memberDecisionKind"
                  className="form-control"
                  value={decisionKind}
                  onChange={(e) => setDecisionKind(e.target.value as 'admitMember' | 'verifyNominees' | 'exitMembership')}
                >
                  <option value="admitMember">admitMember</option>
                  <option value="verifyNominees">verifyNominees</option>
                  <option value="exitMembership">exitMembership</option>
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.memberNumber}</span>
                <select
                  name="memberDecisionTargetId"
                  className="form-control"
                  value={decisionMemberId}
                  onChange={(e) => setDecisionMemberId(e.target.value)}
                >
                  <option value="">{copy.customerSelectMemberLabel}</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.memberNumber} &middot; {m.name} ({m.membershipStatus})
                    </option>
                  ))}
                </select>
              </label>
              {decisionKind === 'verifyNominees' && (
                <label className="workspace-field workspace-field--full">
                  <span>{copy.customerNomineeRevisionLabel}</span>
                  <input
                    name="memberDecisionRevision"
                    className="form-control"
                    value={decisionRevision}
                    onChange={(e) => setDecisionRevision(e.target.value)}
                  />
                </label>
              )}
              {decisionKind === 'exitMembership' && (
                <>
                  <label className="workspace-field">
                    <span>{copy.opsRequestRef}</span>
                    <input
                      name="memberExitKey"
                      className="form-control"
                      value={exitKey}
                      onChange={(e) => setExitKey(e.target.value)}
                    />
                  </label>
                  <label className="workspace-field">
                    <span>{copy.approvalHash}</span>
                    <input
                      name="memberExitEvidenceHash"
                      className="form-control"
                      value={exitEvidenceHash}
                      onChange={(e) => setExitEvidenceHash(e.target.value)}
                    />
                  </label>
                </>
              )}
            </div>
            <div className="workspace-subtable">
              <CustomerPolicyDecisionPanel
                key={decisionKind}
                copy={copy}
                activeBranchId={activeBranchId}
                reviewerRole={reviewerRole}
                title={copy.customerRecordDecisionBtn}
                targetKind={decisionKind}
                rules={
                  decisionKind === 'admitMember'
                    ? ['N02']
                    : decisionKind === 'verifyNominees'
                      ? ['N02', 'N13']
                      : ['N02', 'N03', 'N13']
                }
                buildTarget={() => {
                  if (!decisionMemberId) return null;
                  if (decisionKind === 'admitMember') return { memberId: decisionMemberId };
                  if (decisionKind === 'verifyNominees') {
                    return decisionRevision.trim()
                      ? { memberProfileId: decisionMemberId, revision: decisionRevision.trim() }
                      : null;
                  }
                  return {
                    memberProfileId: decisionMemberId,
                    requestKey: exitKey.trim(),
                    exitType: 'VOLUNTARY_EXIT',
                    evidenceHash: exitEvidenceHash.trim(),
                  };
                }}
                onRecorded={() => router.refresh()}
              />
            </div>
          </section>
        )}
      </div>

      <section className="card workspace-panel" aria-labelledby="customer-members-directory-title">
        <div className="card-header">
          <h2 id="customer-members-directory-title">{copy.members}</h2>
          <div className="workspace-filters">
            <label className="workspace-filter">
              <span>{copy.search}</span>
              <input
                id="members-search"
                name="query"
                type="search"
                className="form-control"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={copy.search}
              />
            </label>
            <label className="workspace-filter">
              <span>{copy.statusLabel}</span>
              <select id="members-status-filter" name="statusFilter" className="form-control" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="all">{copy.customerAllStatuses}</option>
                <option value="approved">{copy.policyApproved}</option>
                <option value="verification_pending">{copy.policyPending}</option>
                <option value="exited">{copy.customerExitedStatus}</option>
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
                <th>{copy.customerActionsLabel}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={9}>{copy.noMembers}</td></tr>
              ) : filtered.map((m) => {
                const admitDecisions = activeDecisions.filter((d) => d.command === 'admitMember' && d.subjectRef === m.id);
                return (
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
                        {m.membershipStatus === 'approved' ? copy.policyApproved : m.membershipStatus}
                      </span>
                    </td>
                    <td>{numbers.format(m.shareCount)}</td>
                    <td>{numbers.format(m.depositCount)}</td>
                    <td>{numbers.format(m.loanCount)}</td>
                    <td>
                      <div className="workspace-row-actions">
                        <button
                          type="button"
                          className="btn btn-secondary"
                          disabled={busy || !ready}
                          onClick={() =>
                            void sendMemberCommand(
                              { command: 'getMemberDetail', memberId: m.id },
                              (detail) => setSelectedDetail(detail as MemberDetail),
                            )
                          }
                        >
                          {copy.customerViewDetailBtn}
                        </button>
                        {reviewerRole === 'checker' && m.membershipStatus === 'verification_pending' && (
                          <form
                            className="workspace-inline-form"
                            onSubmit={(e) => {
                              e.preventDefault();
                              const decisionId = String(new FormData(e.currentTarget).get('decisionId') ?? '');
                              void sendMemberCommand({ command: 'approveMembership', memberId: m.id, decisionId });
                            }}
                          >
                            <select name="decisionId" className="form-control" required defaultValue={admitDecisions[0]?.id ?? ''}>
                              <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                              {admitDecisions.map((d) => (
                                <option key={d.id} value={d.id}>{d.id.slice(0, 14)}</option>
                              ))}
                            </select>
                            <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                              {copy.approveButton}
                            </button>
                          </form>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {selectedDetail && (
        <section className="card workspace-panel" aria-labelledby="customer-member-detail-title">
          <div className="card-header">
            <h2 id="customer-member-detail-title">
              {selectedDetail.memberNumber} &middot; {selectedDetail.name}
            </h2>
            <button type="button" className="btn btn-secondary" onClick={() => setSelectedDetail(null)}>
              {copy.customerCloseBtn}
            </button>
          </div>
          <dl className="workspace-kv-list">
            <div><dt>{copy.statusLabel}</dt><dd>{selectedDetail.membershipStatus}</dd></div>
            <div><dt>{copy.customerDobLabel}</dt><dd>{selectedDetail.dateOfBirth}</dd></div>
            <div><dt>{copy.kycVerified}</dt><dd>{selectedDetail.kycStatus}</dd></div>
            <div><dt>{copy.phoneLabel}</dt><dd>{selectedDetail.maskedPhone}</dd></div>
          </dl>
          <div className="workspace-grid-2">
            <div>
              <h3>{copy.customerNomineesTitle}</h3>
              {selectedDetail.nominees.length === 0 ? (
                <p className="workspace-muted">{copy.customerNone}</p>
              ) : (
                <div className="table-container">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>{copy.customerNomineeRevisionLabel}</th>
                        <th>{copy.customerNomineeRefLabel}</th>
                        <th>{copy.customerRelationshipLabel}</th>
                        <th>{copy.statusLabel}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedDetail.nominees.map((n) => (
                        <tr key={n.id}>
                          <td>{n.revision}</td>
                          <td>{n.nomineeRef}</td>
                          <td>{n.relationship} ({n.sharePct}%)</td>
                          <td>{n.verified ? copy.policyApproved : copy.policyPending}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            <div>
              <h3>{copy.deposits} &amp; {copy.securedLoansWorkbench}</h3>
              <dl className="workspace-kv-list">
                <div><dt>{copy.shares}</dt><dd>{numbers.format(selectedDetail.allotments.length)}</dd></div>
                <div><dt>{copy.deposits}</dt><dd>{numbers.format(selectedDetail.deposits.length)}</dd></div>
                <div><dt>{copy.securedLoansWorkbench}</dt><dd>{numbers.format(selectedDetail.loans.length)}</dd></div>
              </dl>
            </div>
          </div>
        </section>
      )}

      <div className="workspace-grid-2">
        <section className="card workspace-panel" aria-labelledby="customer-nominees-title">
          <div className="card-header">
            <h2 id="customer-nominees-title">{copy.customerNomineesTitle}</h2>
          </div>
          {reviewerRole === 'maker' && (
            <form className="workspace-form-grid" onSubmit={(e) => void submitNomineeProposal(e)}>
              <label className="workspace-field">
                <span>{copy.memberNumber}</span>
                <select name="memberProfileId" className="form-control" required defaultValue="">
                  <option value="" disabled>{copy.customerSelectMemberLabel}</option>
                  {members.filter((m) => m.membershipStatus === 'approved').map((m) => (
                    <option key={m.id} value={m.id}>{m.memberNumber} &middot; {m.name}</option>
                  ))}
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.customerNomineeRevisionLabel}</span>
                <input name="revision" className="form-control" defaultValue="rev-01" required />
              </label>
              <label className="workspace-field">
                <span>{copy.opsValueDate}</span>
                <input name="effectiveFrom" type="date" className="form-control" defaultValue={businessDate} required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerNomineeRefLabel}</span>
                <input name="nomineeRef" className="form-control" defaultValue="nominee-01" required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerRelationshipLabel}</span>
                <input name="relationship" className="form-control" defaultValue="spouse" required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerSharePctLabel}</span>
                <input name="sharePct" className="form-control" defaultValue="100.00" required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerMinorFlagLabel}</span>
                <select name="minor" className="form-control" defaultValue="false">
                  <option value="false">{copy.customerNone}</option>
                  <option value="true">{copy.customerStatusActive}</option>
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.customerGuardianRefLabel}</span>
                <input name="guardianRef" className="form-control" />
              </label>
              <label className="workspace-field workspace-field--full">
                <span>{copy.approvalHash}</span>
                <input name="evidenceHash" className="form-control" defaultValue={'d'.repeat(64)} required />
              </label>
              <div className="workspace-form-actions">
                <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                  {copy.customerProposeNomineesBtn}
                </button>
              </div>
            </form>
          )}
          {reviewerRole === 'checker' && (
            <form className="workspace-form-grid" onSubmit={(e) => void submitVerifyNominees(e)}>
              <label className="workspace-field">
                <span>{copy.memberNumber}</span>
                <select name="memberProfileId" className="form-control" required defaultValue="">
                  <option value="" disabled>{copy.customerSelectMemberLabel}</option>
                  {members.filter((m) => m.membershipStatus === 'approved').map((m) => (
                    <option key={m.id} value={m.id}>{m.memberNumber} &middot; {m.name}</option>
                  ))}
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.customerNomineeRevisionLabel}</span>
                <input name="revision" className="form-control" defaultValue={nominees[0]?.revision ?? 'rev-01'} required />
              </label>
              <label className="workspace-field workspace-field--full">
                <span>{copy.customerDecisionIdLabel}</span>
                <select name="decisionId" className="form-control" required defaultValue="">
                  <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                  {activeDecisions.filter((d) => d.command === 'verifyNominees').map((d) => (
                    <option key={d.id} value={d.id}>{d.id} ({d.subjectRef.slice(0, 12)})</option>
                  ))}
                </select>
              </label>
              <div className="workspace-form-actions">
                <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                  {copy.customerVerifyNomineesBtn}
                </button>
              </div>
            </form>
          )}
        </section>

        <section className="card workspace-panel" aria-labelledby="customer-member-exit-title">
          <div className="card-header">
            <h2 id="customer-member-exit-title">{copy.customerMemberExitTitle}</h2>
          </div>
          {reviewerRole === 'checker' ? (
            <form className="workspace-form-grid" onSubmit={(e) => void submitMemberExit(e)}>
              <label className="workspace-field">
                <span>{copy.memberNumber}</span>
                <select name="memberProfileId" className="form-control" required defaultValue="">
                  <option value="" disabled>{copy.customerSelectMemberLabel}</option>
                  {members.filter((m) => m.membershipStatus === 'approved').map((m) => (
                    <option key={m.id} value={m.id}>{m.memberNumber} &middot; {m.name}</option>
                  ))}
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.opsRequestRef}</span>
                <input name="requestKey" className="form-control" defaultValue="exit-req-01" required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerRequestTypeLabel}</span>
                <select name="exitType" className="form-control" defaultValue="VOLUNTARY_EXIT">
                  <option value="VOLUNTARY_EXIT">VOLUNTARY_EXIT</option>
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.customerDecisionIdLabel}</span>
                <select name="decisionId" className="form-control" required defaultValue="">
                  <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                  {activeDecisions.filter((d) => d.command === 'exitMembership').map((d) => (
                    <option key={d.id} value={d.id}>{d.id} ({d.subjectRef.slice(0, 12)})</option>
                  ))}
                </select>
              </label>
              <label className="workspace-field workspace-field--full">
                <span>{copy.approvalHash}</span>
                <input name="evidenceHash" className="form-control" defaultValue={'c'.repeat(64)} required />
              </label>
              <div className="workspace-form-actions">
                <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                  {copy.customerExecuteMemberExitBtn}
                </button>
              </div>
            </form>
          ) : (
            <p className="workspace-muted">{copy.customerCheckerRequiredNote}</p>
          )}
        </section>
      </div>
    </div>
  );
}
