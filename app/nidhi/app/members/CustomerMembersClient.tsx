'use client';

import { useMemo, useState, useSyncExternalStore, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import CustomerPolicyDecisionPanel from '@/components/nidhi/CustomerPolicyDecisionPanel';
import {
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
import { NIDHI_CUSTOMER_MEMBERS_API_PATH } from '@/lib/nidhi/edition';
import CustomerMembersKycPanel from './CustomerMembersKycPanel';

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
  netShareCount?: number;
  nominees: {
    id: string;
    revision: string;
    nomineeNumber: number;
    nomineeRef: string;
    relationship: string;
    sharePct: string;
    effectiveFrom: string;
    verified: boolean;
    hasProof: boolean;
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
    postedPrincipal?: string;
    accruedInterest?: string;
  }[];
  loans: {
    id: string;
    loanCode: string;
    status: string;
    principal: string;
    outstandingPrincipal: string;
  }[];
};

type MembersTab = 'directory' | 'candidates' | 'nominees' | 'governance';
type DetailTab = 'overview' | 'nominees' | 'portfolio';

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
  const [activeTab, setActiveTab] = useState<MembersTab>('directory');
  const [detailTab, setDetailTab] = useState<DetailTab>('overview');
  const [newMemberOpen, setNewMemberOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();
  const [selectedDetail, setSelectedDetail] = useState<MemberDetail | null>(null);
  const [decisionKind, setDecisionKind] = useState<'admitMember' | 'verifyNominees' | 'exitMembership'>('admitMember');
  const [decisionMemberId, setDecisionMemberId] = useState(members[0]?.id ?? '');
  const [decisionRevision, setDecisionRevision] = useState('');
  const [exitKey, setExitKey] = useState('');
  const [exitEvidenceHash, setExitEvidenceHash] = useState('');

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

  const activeFilterCount = (query.trim() ? 1 : 0) + (statusFilter !== 'all' ? 1 : 0);

  const activeDecisions = useMemo(
    () => policyDecisions.filter((d) => !d.consumed && d.status === 'ALLOW'),
    [policyDecisions],
  );

  async function sendMemberCommand(payload: Record<string, unknown>, onSuccess?: (data: unknown) => void, proof?: File) {
    setBusy(true);
    setNotice(undefined);
    try {
      const headers: Record<string, string> = { 'x-branch-id': activeBranchId };
      let body: FormData | string;
      if (proof) {
        const { command: _command, ...proposal } = payload;
        body = new FormData();
        body.set('proposal', JSON.stringify(proposal));
        body.set('proof', proof);
      } else {
        headers['Content-Type'] = 'application/json';
        body = JSON.stringify(payload);
      }
      const res = await fetch(NIDHI_CUSTOMER_MEMBERS_API_PATH, {
        method: 'POST',
        headers,
        body,
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(proof ? copy.customerNomineeProofUploadFailed : json?.error || copy.readError);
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
      () => {
        form.reset();
        setNewMemberOpen(false);
      },
    );
  }

  async function submitNomineeProposal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fd = new FormData(form);
    const proof = fd.get('nomineeProof');
    if (!(proof instanceof File) || !proof.size) {
      setNotice({ error: true, message: copy.customerNomineeProofUploadFailed });
      return;
    }
    const minor = fd.get('minor') === 'true';
    const guardianRef = String(fd.get('guardianRef') ?? '').trim();
    await sendMemberCommand(
      {
        command: 'proposeNominees',
        memberProfileId: String(fd.get('memberProfileId') ?? ''),
        revision: String(fd.get('revision') ?? '').trim(),
        effectiveFrom: String(fd.get('effectiveFrom') ?? businessDate),
        nominees: [
          {
            nomineeRef: String(fd.get('nomineeRef') ?? '').trim(),
            relationship: String(fd.get('relationship') ?? '').trim(),
            sharePct: String(fd.get('sharePct') ?? '').trim(),
            minor,
            ...(minor && guardianRef ? { guardianRef } : {}),
          },
        ],
      },
      () => form.reset(),
      proof,
    );
  }

  async function downloadNomineeProof(memberId: string, revision: string) {
    setBusy(true);
    setNotice(undefined);
    try {
      const params = new URLSearchParams({ memberId, proofRevision: revision });
      const response = await fetch(`${NIDHI_CUSTOMER_MEMBERS_API_PATH}?${params}`, {
        headers: { 'x-branch-id': activeBranchId },
      });
      if (!response.ok) throw new Error(copy.readError);
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = response.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] ?? 'nominee-proof';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch {
      setNotice({ error: true, message: copy.readError });
    } finally {
      setBusy(false);
    }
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

  const approvedCount = members.filter((m) => m.membershipStatus === 'approved').length;
  const pendingCount = members.filter((m) => m.membershipStatus === 'verification_pending').length;

  const metrics: MetricItem[] = [
    { id: 'total-members', label: copy.members, value: numbers.format(members.length), icon: 'groups' },
    { id: 'approved-members', label: copy.policyApproved, value: numbers.format(approvedCount), icon: 'verified' },
    { id: 'pending-members', label: copy.policyPending, value: numbers.format(pendingCount), icon: 'pending_actions' },
    ...(shareTerms ? [{
      id: 'nominal-value',
      label: copy.customerShareNominalValue,
      value: shareTerms.nominalValue,
      icon: 'payments',
    }] : []),
  ];

  const memberColumns: DataColumn<MemberRow>[] = [
    { key: 'memberNumber', label: copy.memberNumber, sortValue: (m) => m.memberNumber, render: (m) => <strong>{m.memberNumber}</strong> },
    {
      key: 'name',
      label: copy.fullNameLabel,
      sortValue: (m) => m.name,
      render: (m) => (
        <div>
          <div className="workspace-cell-primary">{m.name}</div>
          <div className="workspace-cell-secondary">{m.customerCode} &middot; {numbers.format(m.nomineeCount)}</div>
        </div>
      ),
    },
    { key: 'phone', label: copy.phoneLabel, render: (m) => m.maskedPhone },
    {
      key: 'kyc',
      label: copy.kycVerified,
      render: (m) => (
        <StatusBadge
          status={m.kycStatus === 'verified' ? 'APPROVED' : 'PENDING'}
          label={m.kycStatus === 'verified' ? copy.kycVerified : copy.kycPending}
        />
      ),
    },
    {
      key: 'membership',
      label: copy.membership,
      render: (m) => (
        <StatusBadge
          status={m.membershipStatus === 'approved' ? 'APPROVED' : m.membershipStatus === 'exited' ? 'CLOSED' : 'PENDING'}
          label={m.membershipStatus === 'approved' ? copy.policyApproved : m.membershipStatus === 'exited' ? copy.customerExitedStatus : copy.policyPending}
        />
      ),
    },
    {
      key: 'portfolio',
      label: `${copy.shares} / ${copy.deposits} / ${copy.securedLoansWorkbench}`,
      align: 'right',
      render: (m) => `${numbers.format(m.shareCount)} / ${numbers.format(m.depositCount)} / ${numbers.format(m.loanCount)}`,
    },
    {
      key: 'actions',
      label: copy.customerActionsLabel,
      render: (m) => {
        const admitDecisions = activeDecisions.filter((d) => d.command === 'admitMember' && d.subjectRef === m.id);
        return (
          <div className="workspace-row-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busy || !ready}
              onClick={() =>
                void sendMemberCommand(
                  { command: 'getMemberDetail', memberId: m.id },
                  (detail) => {
                    setDetailTab('overview');
                    setSelectedDetail(detail as MemberDetail);
                  },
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
                <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !ready}>
                  {copy.approveButton}
                </button>
              </form>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="workspace-stack">
      <PageHeader
        as="h2"
        title={copy.members}
        subtitle={copy.customerNavMembers}
        actions={reviewerRole === 'maker' ? (
          <button type="button" className="btn btn-primary" disabled={!ready} onClick={() => setNewMemberOpen(true)}>
            {copy.customerNewMemberTitle}
          </button>
        ) : undefined}
      />

      {notice && <InlineNotice tone={notice.error ? 'danger' : 'success'} message={notice.message} />}

      <MetricStrip items={metrics} ariaLabel={copy.members} />

      <SectionTabs
        ariaLabel={copy.members}
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'directory', label: copy.members, count: members.length, icon: 'groups' },
          { id: 'candidates', label: copy.customerCandidateTab, count: candidateCustomers.length, icon: 'person_add' },
          { id: 'nominees', label: copy.customerNomineesTitle, count: nominees.length, icon: 'family_restroom' },
          { id: 'governance', label: `${copy.customerPolicyDecisionSection} / ${copy.customerMemberExitTitle}`, icon: 'policy' },
        ]}
      />

      {activeTab === 'directory' && (
        <section aria-labelledby="customer-members-directory-title">
          <h2 id="customer-members-directory-title" className="sr-only">{copy.members}</h2>
          <DataTable
            copy={copy}
            rows={filtered}
            columns={memberColumns}
            rowKey={(m) => m.id}
            caption={copy.members}
            emptyTitle={copy.noMembers}
            toolbar={
              <FilterBar
                copy={copy}
                search={query}
                onSearchChange={setQuery}
                searchPlaceholder={copy.search}
                activeFilterCount={activeFilterCount}
                onClear={() => {
                  setQuery('');
                  setStatusFilter('all');
                }}
                selects={[
                  {
                    id: 'members-status-filter',
                    label: copy.statusLabel,
                    value: statusFilter,
                    onChange: setStatusFilter,
                    options: [
                      { value: 'all', label: copy.customerAllStatuses },
                      { value: 'approved', label: copy.policyApproved },
                      { value: 'verification_pending', label: copy.policyPending },
                      { value: 'exited', label: copy.customerExitedStatus },
                    ],
                  },
                ]}
              />
            }
          />
        </section>
      )}

      {activeTab === 'candidates' && (
        <CustomerMembersKycPanel
          copy={copy}
          businessDate={businessDate}
          reviewerRole={reviewerRole}
          busy={busy || !ready}
          candidateCustomers={candidateCustomers}
          sendMemberCommand={sendMemberCommand}
        />
      )}

      {activeTab === 'nominees' && (
        <section className="card workspace-panel" aria-labelledby="customer-nominees-title">
          <div className="card-header">
            <h2 id="customer-nominees-title">{copy.customerNomineesTitle}</h2>
          </div>
          {reviewerRole === 'maker' && (
            <form method="post" encType="multipart/form-data" className="workspace-form-grid" onSubmit={(e) => void submitNomineeProposal(e)}>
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
                <input name="revision" className="form-control" required />
              </label>
              <label className="workspace-field">
                <span>{copy.opsValueDate}</span>
                <input name="effectiveFrom" type="date" className="form-control" defaultValue={businessDate} required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerNomineeRefLabel}</span>
                <input name="nomineeRef" className="form-control" required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerRelationshipLabel}</span>
                <input name="relationship" className="form-control" required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerSharePctLabel}</span>
                <input name="sharePct" className="form-control" required />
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
                <span>{copy.customerNomineeProofLabel}</span>
                <input name="nomineeProof" type="file" className="form-control" accept="application/pdf,image/png,image/jpeg" required />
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
                <input name="revision" className="form-control" defaultValue={nominees[0]?.revision ?? ''} required />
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
          {!reviewerRole && <p className="workspace-muted">{copy.customerMakerRequiredNote}</p>}
        </section>
      )}

      {activeTab === 'governance' && (
        <div className="workspace-grid-2">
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
                    disabled={!ready}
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
                    return exitKey.trim() && exitEvidenceHash.trim()
                      ? {
                          memberProfileId: decisionMemberId,
                          requestKey: exitKey.trim(),
                          exitType: 'VOLUNTARY_EXIT',
                          evidenceHash: exitEvidenceHash.trim(),
                        }
                      : null;
                  }}
                  onRecorded={() => router.refresh()}
                />
              </div>
            </section>
          )}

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
                  <input name="requestKey" className="form-control" required />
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
                  <input name="evidenceHash" className="form-control" pattern="[a-fA-F0-9]{64}" required />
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
      )}

      <Drawer
        open={newMemberOpen}
        onClose={() => setNewMemberOpen(false)}
        title={copy.customerNewMemberTitle}
        closeLabel={copy.uiClose}
      >
        <section aria-labelledby="customer-new-member-title">
          <h3 id="customer-new-member-title" className="sr-only">{copy.customerNewMemberTitle}</h3>
          {candidateCustomers.length === 0 ? (
            <p className="workspace-muted">{copy.customerNoCandidateCustomers}</p>
          ) : (
            <form className="workspace-form-grid" onSubmit={(e) => void submitApplication(e)}>
              <label className="workspace-field workspace-field--full">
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
              <label className="workspace-field workspace-field--full">
                <span>{copy.approvalHash}</span>
                <input name="evidenceHash" className="form-control" required minLength={64} maxLength={64} pattern="[a-fA-F0-9]{64}" />
              </label>
              <div className="workspace-form-actions">
                <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                  {copy.customerSubmitMemberBtn}
                </button>
              </div>
            </form>
          )}
        </section>
      </Drawer>

      <Drawer
        open={Boolean(selectedDetail)}
        onClose={() => setSelectedDetail(null)}
        title={selectedDetail ? `${selectedDetail.memberNumber} · ${selectedDetail.name}` : ''}
        wide
        closeLabel={copy.uiClose}
      >
        {selectedDetail && (
          <DetailLayout
            reference={selectedDetail.memberNumber}
            title={selectedDetail.name}
            status={selectedDetail.membershipStatus === 'approved' ? 'APPROVED' : 'PENDING'}
            statusLabel={selectedDetail.membershipStatus}
            metadata={[
              { label: copy.customerDobLabel, value: selectedDetail.dateOfBirth },
              { label: copy.kycVerified, value: selectedDetail.kycStatus },
              { label: copy.phoneLabel, value: selectedDetail.maskedPhone },
              { label: copy.shares, value: numbers.format(selectedDetail.allotments.length) },
              { label: copy.deposits, value: numbers.format(selectedDetail.deposits.length) },
              { label: copy.securedLoansWorkbench, value: numbers.format(selectedDetail.loans.length) },
            ]}
          >
            <SectionTabs
              ariaLabel={selectedDetail.name}
              activeTab={detailTab}
              onChange={setDetailTab}
              tabs={[
                { id: 'overview', label: copy.uiOverview },
                { id: 'nominees', label: copy.customerNomineesTitle, count: selectedDetail.nominees.length },
                { id: 'portfolio', label: `${copy.shares} / ${copy.deposits} / ${copy.securedLoansWorkbench}` },
              ]}
            />
            {detailTab === 'overview' && (
              <dl className="nidhi-kv-grid">
                <div className="nidhi-kv-item"><dt>{copy.memberNumber}</dt><dd>{selectedDetail.memberNumber}</dd></div>
                <div className="nidhi-kv-item"><dt>{copy.statusLabel}</dt><dd>{selectedDetail.membershipStatus}</dd></div>
                <div className="nidhi-kv-item"><dt>{copy.kycVerified}</dt><dd>{selectedDetail.kycStatus}</dd></div>
                <div className="nidhi-kv-item"><dt>{copy.phoneLabel}</dt><dd>{selectedDetail.maskedPhone}</dd></div>
                {typeof selectedDetail.netShareCount === 'number' && (
                  <div className="nidhi-kv-item"><dt>{copy.customerNetSharesLabel}</dt><dd>{numbers.format(selectedDetail.netShareCount)}</dd></div>
                )}
              </dl>
            )}
            {detailTab === 'nominees' && (
              selectedDetail.nominees.length === 0 ? (
                <p className="workspace-muted">{copy.customerNone}</p>
              ) : (
                <div className="nidhi-table-scroll">
                  <table className="nidhi-table">
                    <thead>
                      <tr>
                        <th>{copy.customerNomineeRevisionLabel}</th>
                        <th>{copy.customerNomineeRefLabel}</th>
                        <th>{copy.customerRelationshipLabel}</th>
                        <th>{copy.statusLabel}</th>
                        {reviewerRole && <th>{copy.customerNomineeProofLabel}</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {selectedDetail.nominees.map((n) => (
                        <tr key={n.id}>
                          <td>{n.revision}</td>
                          <td>{n.nomineeRef}</td>
                          <td>{n.relationship} ({n.sharePct}%)</td>
                          <td><StatusBadge status={n.verified ? 'APPROVED' : 'PENDING'} label={n.verified ? copy.policyApproved : copy.policyPending} /></td>
                          {reviewerRole && <td>
                            {n.hasProof ? (
                              <button type="button" className="btn btn-secondary" disabled={busy}
                                onClick={() => void downloadNomineeProof(selectedDetail.id, n.revision)}>
                                {copy.customerDownloadNomineeProof}
                              </button>
                            ) : copy.customerNone}
                          </td>}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            )}
            {detailTab === 'portfolio' && (
              <div className="workspace-stack">
                {selectedDetail.allotments.length > 0 && (
                  <div className="nidhi-table-scroll">
                    <table className="nidhi-table">
                      <thead>
                        <tr><th>{copy.shares}</th><th>{copy.customerShareCountLabel}</th><th>{copy.customerCollectionAmountLabel}</th></tr>
                      </thead>
                      <tbody>
                        {selectedDetail.allotments.map((a) => (
                          <tr key={a.id}><td>{a.certificateNo}</td><td>{numbers.format(a.shareCount)}</td><td className="nidhi-num">{a.paidAmount}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {selectedDetail.deposits.length > 0 && (
                  <div className="nidhi-table-scroll">
                    <table className="nidhi-table">
                      <thead>
                        <tr>
                          <th>{copy.deposits}</th>
                          <th>{copy.statusLabel}</th>
                          <th className="nidhi-num">{copy.customerCollectionAmountLabel}</th>
                          <th className="nidhi-num">{copy.customerPostedPrincipalLabel}</th>
                          <th className="nidhi-num">{copy.customerAccruedInterestLabel}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedDetail.deposits.map((d) => (
                          <tr key={d.id}>
                            <td>{d.accountNumber} ({d.kind})</td>
                            <td>{d.status}</td>
                            <td className="nidhi-num">{d.contractedAmount}</td>
                            <td className="nidhi-num">{d.postedPrincipal ?? '-'}</td>
                            <td className="nidhi-num">{d.accruedInterest ?? '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {selectedDetail.loans.length > 0 && (
                  <div className="nidhi-table-scroll">
                    <table className="nidhi-table">
                      <thead>
                        <tr><th>{copy.securedLoansWorkbench}</th><th>{copy.statusLabel}</th><th className="nidhi-num">{copy.customerCollectionAmountLabel}</th></tr>
                      </thead>
                      <tbody>
                        {selectedDetail.loans.map((l) => (
                          <tr key={l.id}><td>{l.loanCode}</td><td>{l.status}</td><td className="nidhi-num">{l.outstandingPrincipal}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </DetailLayout>
        )}
      </Drawer>
    </div>
  );
}
