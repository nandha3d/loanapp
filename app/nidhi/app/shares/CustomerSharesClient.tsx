'use client';

import { useMemo, useState, useSyncExternalStore, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import CustomerPolicyDecisionPanel from '@/components/nidhi/CustomerPolicyDecisionPanel';
import CustomerSharesGovernancePanel from './CustomerSharesGovernancePanel';
import {
  DataTable,
  Drawer,
  FilterBar,
  InlineNotice,
  MetricStrip,
  PageHeader,
  ReceiptTemplate,
  SectionTabs,
  StatusBadge,
  type DataColumn,
  type MetricItem,
} from '@/components/nidhi/ui';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_SHARES_API_PATH } from '@/lib/nidhi/edition';

const subscribeToHydration = () => () => {};

type SharesData = {
  shareTerms: {
    id: string;
    nominalValue: string;
    minimumFdShares: number;
    minimumRdShares: number;
    minimumAge: number;
  } | null;
  pendingShareTerms: {
    id: string;
    policyVersionId: string;
    nominalValue: string;
    minimumFdShares: number;
    minimumRdShares: number;
    minimumAge: number;
  }[];
  activePolicyVersionId: string | null;
  policyDecisions: {
    id: string;
    command: string;
    subjectRef: string;
    status: string;
    consumed: boolean;
    evaluatedAt: string;
  }[];
  bankLines: {
    id: string;
    postingDate: string;
    reference: string;
    description: string;
    direction: 'CREDIT' | 'DEBIT';
    amount: string;
    bankLabel: string;
  }[];
  approvedMembers: { id: string; memberNumber: string; name: string; customerCode: string }[];
  applications: {
    id: string;
    memberProfileId: string;
    memberNumber: string;
    memberName: string;
    shareClass: string;
    shareCount: number;
    nominalValue: string;
    totalAmount: string;
    funded: boolean;
    allotment: { id: string; certificateNo: string; range: string; date: string } | null;
    createdAt: string;
  }[];
  certificates: {
    id: string;
    allotmentId: string;
    serialNumber: string;
    range: string;
    shareCount: number;
    status: string;
    issuedAt: string;
  }[];
  transfers: {
    id: string;
    requestKey: string;
    shares: number;
    status: string;
    reason: string;
    createdAt: string;
  }[];
  dividends: {
    id: string;
    fyCode: string;
    resolutionRef: string;
    eligibleShares: number;
    dividendRatePct: string;
    totalGross: string;
    status: string;
    recordDate: string;
  }[];
  exits: {
    id: string;
    requestKey: string;
    exitType: string;
    status: string;
    blockerReason: string | null;
    createdAt: string;
  }[];
  authorizedCapital: {
    issuedShares: number;
    current: {
      id: string;
      authorizedShares: number;
      nominalValue: string;
      effectiveFrom: string;
      reason: string;
    } | null;
    pending: {
      id: string;
      authorizedShares: number;
      nominalValue: string;
      effectiveFrom: string;
      reason: string;
    }[];
  };
};

type CertificatePreview = {
  id: string;
  serialNumber: string;
  distinctiveFrom: number;
  distinctiveTo: number;
  shareCount: number;
  templateVersion: string;
  artifactHash: string;
  status: string;
  issuedAt: string;
  memberNumber: string;
  memberName: string;
  customerCode: string;
};

type SharesTab = 'applications' | 'holdings' | 'transfers' | 'dividends' | 'governance' | 'terms';

export default function CustomerSharesClient({
  copy,
  language,
  activeBranchId,
  businessDate,
  reviewerRole,
  data,
}: {
  copy: typeof en.nidhi;
  language: string;
  activeBranchId: string;
  businessDate: string;
  reviewerRole: 'maker' | 'checker' | null;
  data: SharesData;
}) {
  const router = useRouter();
  const ready = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const [activeTab, setActiveTab] = useState<SharesTab>('applications');
  const [requestOpen, setRequestOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();
  const [certPreview, setCertPreview] = useState<CertificatePreview | null>(null);
  const [decisionKind, setDecisionKind] = useState<
    'approveShareTerms' | 'shareSubscription' | 'shareAllotment' | 'transferShares' | 'declareDividend'
  >('shareSubscription');
  const [selectedTermsId, setSelectedTermsId] = useState(data.pendingShareTerms[0]?.id ?? '');
  const [selectedAppId, setSelectedAppId] = useState(data.applications[0]?.id ?? '');
  const [decisionDate, setDecisionDate] = useState(businessDate);
  const [resolutionHash, setResolutionHash] = useState('');
  const [transferKey, setTransferKey] = useState('');
  const [transferFromId, setTransferFromId] = useState(data.approvedMembers[0]?.id ?? '');
  const [transferToId, setTransferToId] = useState(data.approvedMembers[1]?.id ?? '');
  const [transferShares, setTransferShares] = useState('');
  const [transferReason, setTransferReason] = useState('');
  const [divPhase, setDivPhase] = useState<'terms' | 'posting'>('terms');
  const [divFyCode, setDivFyCode] = useState('');
  const [divResolutionRef, setDivResolutionRef] = useState('');
  const [divRecordDate, setDivRecordDate] = useState(businessDate);
  const [divProfit, setDivProfit] = useState('');
  const [divRatePct, setDivRatePct] = useState('');
  const [divCapPct, setDivCapPct] = useState('');
  const [divFaceValue, setDivFaceValue] = useState(data.shareTerms?.nominalValue ?? '');
  const [divEvidenceHash, setDivEvidenceHash] = useState('');

  const numbers = new Intl.NumberFormat(language);
  const activeDecisions = useMemo(
    () => data.policyDecisions.filter((d) => !d.consumed && d.status === 'ALLOW'),
    [data.policyDecisions],
  );
  const creditBankLines = useMemo(
    () => data.bankLines.filter((l) => l.direction === 'CREDIT'),
    [data.bankLines],
  );

  const filteredApps = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return data.applications;
    return data.applications.filter(
      (a) => a.memberNumber.toLowerCase().includes(q) || a.memberName.toLowerCase().includes(q),
    );
  }, [data.applications, query]);

  async function sendShareCommand(payload: Record<string, unknown>, onSuccess?: () => void) {
    setBusy(true);
    setNotice(undefined);
    try {
      const res = await fetch(NIDHI_CUSTOMER_SHARES_API_PATH, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-branch-id': activeBranchId,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || copy.readError);
      setNotice({ error: false, message: copy.dividendSaved });
      onSuccess?.();
      router.refresh();
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.readError });
    } finally {
      setBusy(false);
    }
  }

  async function openCertificatePreview(certificateId: string) {
    setBusy(true);
    setNotice(undefined);
    try {
      const res = await fetch(`${NIDHI_CUSTOMER_SHARES_API_PATH}?certificateId=${encodeURIComponent(certificateId)}`, {
        headers: { 'x-branch-id': activeBranchId },
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || copy.readError);
      setCertPreview(json.data as CertificatePreview);
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.readError });
    } finally {
      setBusy(false);
    }
  }

  async function submitFormCommand(
    event: FormEvent<HTMLFormElement>,
    buildPayload: (fd: FormData) => Record<string, unknown>,
    onSuccess?: () => void,
  ) {
    event.preventDefault();
    const form = event.currentTarget;
    await sendShareCommand(buildPayload(new FormData(form)), () => {
      form.reset();
      onSuccess?.();
    });
  }

  const pendingAppsCount = data.applications.filter((a) => !a.allotment).length;
  const totalCapital = data.applications
    .filter((a) => a.funded)
    .reduce((sum, a) => sum + Number(a.totalAmount || 0), 0);

  const metrics: MetricItem[] = [
    { id: 'share-capital', label: copy.shares, value: totalCapital.toFixed(2), icon: 'pie_chart' },
    { id: 'pending-apps', label: copy.customerShareApplicationsTitle, value: numbers.format(pendingAppsCount), icon: 'pending_actions' },
    { id: 'certificates', label: copy.customerCertificateLabel, value: numbers.format(data.certificates.length), icon: 'workspace_premium' },
    { id: 'dividends', label: copy.dividendPayments, value: numbers.format(data.dividends.length), icon: 'payments' },
  ];

  const appColumns: DataColumn<SharesData['applications'][number]>[] = [
    {
      key: 'member',
      label: copy.memberNumber,
      sortValue: (a) => a.memberNumber,
      render: (a) => (
        <div>
          <div className="workspace-cell-primary">{a.memberNumber}</div>
          <div className="workspace-cell-secondary">{a.memberName}</div>
        </div>
      ),
    },
    { key: 'shares', label: copy.customerShareCountLabel, align: 'right', sortValue: (a) => a.shareCount, render: (a) => numbers.format(a.shareCount) },
    { key: 'amount', label: copy.netPayable, align: 'right', render: (a) => a.totalAmount },
    {
      key: 'status',
      label: copy.statusLabel,
      render: (a) => (
        <StatusBadge
          status={a.allotment ? 'APPROVED' : a.funded ? 'PENDING' : 'PENDING'}
          label={a.allotment ? copy.policyApproved : a.funded ? copy.fundingPending : copy.policyPending}
        />
      ),
    },
    {
      key: 'cert',
      label: copy.customerCertificateLabel,
      render: (a) => a.allotment ? `${a.allotment.certificateNo} (${a.allotment.range})` : '—',
    },
    ...(reviewerRole === 'checker'
      ? [{
          key: 'actions',
          label: copy.customerActionsLabel,
          render: (app: SharesData['applications'][number]) => {
            const subDecisions = activeDecisions.filter((d) => d.command === 'allotShares' && d.subjectRef === app.memberProfileId.toLowerCase());
            if (!app.funded) {
              return (
                <form
                  className="workspace-inline-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const fd = new FormData(e.currentTarget);
                    void sendShareCommand({
                      command: 'postShareSubscription',
                      applicationId: app.id,
                      businessDate: String(fd.get('businessDate') ?? businessDate),
                      decisionId: String(fd.get('decisionId') ?? ''),
                      settlementLineId: String(fd.get('settlementLineId') ?? ''),
                    });
                  }}
                >
                  <input name="businessDate" type="date" className="form-control" defaultValue={businessDate} required />
                  <select name="decisionId" className="form-control" required defaultValue="">
                    <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                    {subDecisions.map((d) => <option key={d.id} value={d.id}>{d.id.slice(0, 12)}</option>)}
                  </select>
                  <select name="settlementLineId" className="form-control" required defaultValue="">
                    <option value="" disabled>{copy.customerBankLineLabel}</option>
                    {creditBankLines.map((l) => (
                      <option key={l.id} value={l.id}>{l.reference || l.id.slice(0, 10)} ({l.amount})</option>
                    ))}
                  </select>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !ready}>
                    {copy.customerPostSubscriptionBtn}
                  </button>
                </form>
              );
            }
            if (!app.allotment) {
              return (
                <form
                  className="workspace-inline-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const fd = new FormData(e.currentTarget);
                    void sendShareCommand({
                      command: 'allotShares',
                      applicationId: app.id,
                      businessDate: String(fd.get('businessDate') ?? businessDate),
                      resolutionHash: String(fd.get('resolutionHash') ?? '').trim(),
                      decisionId: String(fd.get('decisionId') ?? ''),
                    });
                  }}
                >
                  <input name="businessDate" type="date" className="form-control" defaultValue={businessDate} required />
                  <input name="resolutionHash" className="form-control" placeholder={copy.customerResolutionHashLabel} pattern="[a-fA-F0-9]{64}" required />
                  <select name="decisionId" className="form-control" required defaultValue="">
                    <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                    {subDecisions.map((d) => <option key={d.id} value={d.id}>{d.id.slice(0, 12)}</option>)}
                  </select>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !ready}>
                    {copy.customerAllotSharesBtn}
                  </button>
                </form>
              );
            }
            return (
              <form
                className="workspace-inline-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  void sendShareCommand({
                    command: 'issueShareCertificate',
                    allotmentId: app.allotment!.id,
                    serialNumber: String(fd.get('serialNumber') ?? '').trim(),
                    templateVersion: 'v1',
                  });
                }}
              >
                <input name="serialNumber" className="form-control" defaultValue={`CERT-${app.allotment.certificateNo}`} required />
                <button type="submit" className="btn btn-secondary btn-sm" disabled={busy || !ready}>
                  {copy.customerIssueCertificateBtn}
                </button>
              </form>
            );
          },
        }]
      : []),
  ];

  const certColumns: DataColumn<SharesData['certificates'][number]>[] = [
    { key: 'serial', label: copy.customerCertificateLabel, sortValue: (c) => c.serialNumber, render: (c) => `${c.serialNumber} (${c.range})` },
    { key: 'shares', label: copy.customerShareCountLabel, align: 'right', render: (c) => numbers.format(c.shareCount) },
    { key: 'status', label: copy.statusLabel, render: (c) => <StatusBadge status={c.status} /> },
    {
      key: 'actions',
      label: copy.customerActionsLabel,
      render: (c) => (
        <button type="button" className="btn btn-secondary btn-sm" disabled={busy || !ready} onClick={() => void openCertificatePreview(c.id)}>
          {copy.customerViewDetailBtn}
        </button>
      ),
    },
  ];

  const transferColumns: DataColumn<SharesData['transfers'][number]>[] = [
    { key: 'ref', label: copy.opsRequestRef, render: (t) => t.requestKey },
    { key: 'shares', label: copy.customerShareCountLabel, align: 'right', render: (t) => numbers.format(t.shares) },
    { key: 'status', label: copy.statusLabel, render: (t) => <StatusBadge status={t.status} /> },
  ];

  const dividendColumns: DataColumn<SharesData['dividends'][number]>[] = [
    { key: 'entitlement', label: copy.dividendEntitlement, render: (d) => `${d.fyCode} · ${d.resolutionRef}` },
    { key: 'gross', label: copy.dividendGross, align: 'right', render: (d) => d.totalGross },
    { key: 'status', label: copy.statusLabel, render: (d) => <StatusBadge status={d.status} /> },
  ];

  return (
    <div className="workspace-stack">
      <PageHeader
        as="h2"
        title={copy.shares}
        subtitle={data.shareTerms ? `${copy.customerShareNominalValue}: ${data.shareTerms.nominalValue}` : undefined}
        actions={reviewerRole === 'maker' ? (
          <button type="button" className="btn btn-primary" disabled={!ready} onClick={() => setRequestOpen(true)}>
            {copy.customerRequestSharesTitle}
          </button>
        ) : undefined}
      />

      {notice && <InlineNotice tone={notice.error ? 'danger' : 'success'} message={notice.message} />}

      <MetricStrip items={metrics} ariaLabel={copy.shares} />

      <SectionTabs
        ariaLabel={copy.shares}
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'applications', label: copy.customerShareApplicationsTitle, count: data.applications.length, icon: 'assignment' },
          { id: 'holdings', label: copy.customerCertificateLabel, count: data.certificates.length, icon: 'workspace_premium' },
          { id: 'transfers', label: copy.customerShareTransferTitle, count: data.transfers.length, icon: 'swap_horiz' },
          { id: 'dividends', label: copy.dividendPayments, count: data.dividends.length, icon: 'payments' },
          { id: 'governance', label: copy.customerSharesGovernanceTab, icon: 'verified_user' },
          { id: 'terms', label: copy.customerShareTermsTitle, icon: 'policy' },
        ]}
      />

      {activeTab === 'applications' && (
        <section aria-labelledby="customer-share-applications-title">
          <h2 id="customer-share-applications-title" className="sr-only">{copy.customerShareApplicationsTitle}</h2>
          <DataTable
            copy={copy}
            rows={filteredApps}
            columns={appColumns}
            rowKey={(a) => a.id}
            caption={copy.customerShareApplicationsTitle}
            emptyTitle={copy.noShareLifecycle}
            toolbar={
              <FilterBar
                copy={copy}
                search={query}
                onSearchChange={setQuery}
                searchPlaceholder={copy.search}
                activeFilterCount={query.trim() ? 1 : 0}
                onClear={() => setQuery('')}
              />
            }
          />
        </section>
      )}

      {activeTab === 'holdings' && (
        <section aria-labelledby="customer-share-certs-title">
          <h2 id="customer-share-certs-title" className="sr-only">{copy.customerCertificateLabel}</h2>
          <DataTable
            copy={copy}
            rows={data.certificates}
            columns={certColumns}
            rowKey={(c) => c.id}
            caption={copy.customerCertificateLabel}
            emptyTitle={copy.noShareLifecycle}
          />
        </section>
      )}

      {activeTab === 'transfers' && (
        <div className="workspace-stack">
          <section className="card workspace-panel" aria-labelledby="customer-share-transfer-title">
            <div className="card-header">
              <h2 id="customer-share-transfer-title">{copy.customerShareTransferTitle}</h2>
            </div>
            {reviewerRole === 'checker' ? (
              <form
                className="workspace-form-grid"
                onSubmit={(e) =>
                  void submitFormCommand(e, (fd) => ({
                    command: 'executeShareTransfer',
                    requestKey: String(fd.get('requestKey') ?? '').trim(),
                    fromMemberId: String(fd.get('fromMemberId') ?? ''),
                    toMemberId: String(fd.get('toMemberId') ?? ''),
                    shares: Number(fd.get('shares') ?? 1),
                    reason: String(fd.get('reason') ?? '').trim(),
                    decisionId: String(fd.get('decisionId') ?? ''),
                  }))
                }
              >
                <label className="workspace-field">
                  <span>{copy.opsRequestRef}</span>
                  <input name="requestKey" className="form-control" required />
                </label>
                <label className="workspace-field">
                  <span>{copy.customerFromMemberLabel}</span>
                  <select name="fromMemberId" className="form-control" required defaultValue="">
                    <option value="" disabled>{copy.customerSelectMemberLabel}</option>
                    {data.approvedMembers.map((m) => <option key={m.id} value={m.id}>{m.memberNumber} &middot; {m.name}</option>)}
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{copy.customerToMemberLabel}</span>
                  <select name="toMemberId" className="form-control" required defaultValue="">
                    <option value="" disabled>{copy.customerSelectMemberLabel}</option>
                    {data.approvedMembers.map((m) => <option key={m.id} value={m.id}>{m.memberNumber} &middot; {m.name}</option>)}
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{copy.customerShareCountLabel}</span>
                  <input name="shares" type="number" min={1} className="form-control" required />
                </label>
                <label className="workspace-field">
                  <span>{copy.remarksLabel}</span>
                  <input name="reason" className="form-control" required />
                </label>
                <label className="workspace-field">
                  <span>{copy.customerDecisionIdLabel}</span>
                  <select name="decisionId" className="form-control" required defaultValue="">
                    <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                    {activeDecisions.filter((d) => d.command === 'transferShares').map((d) => (
                      <option key={d.id} value={d.id}>{d.id.slice(0, 14)}</option>
                    ))}
                  </select>
                </label>
                <div className="workspace-form-actions">
                  <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                    {copy.customerExecuteTransferBtn}
                  </button>
                </div>
              </form>
            ) : (
              <p className="workspace-muted">{copy.customerCheckerRequiredNote}</p>
            )}
          </section>
          <DataTable
            copy={copy}
            rows={data.transfers}
            columns={transferColumns}
            rowKey={(t) => t.id}
            caption={copy.customerShareTransferTitle}
            emptyTitle={copy.noShareLifecycle}
          />
        </div>
      )}

      {activeTab === 'dividends' && (
        <div className="workspace-stack">
          <section className="card workspace-panel" aria-labelledby="customer-dividend-list-title">
            <div className="card-header">
              <h2 id="customer-dividend-list-title">{copy.dividendPayments}</h2>
            </div>
            {reviewerRole === 'checker' && (
              <form
                className="workspace-form-grid"
                onSubmit={(e) =>
                  void submitFormCommand(e, (fd) => ({
                    command: 'declareDividend',
                    fyCode: String(fd.get('fyCode') ?? '').trim(),
                    resolutionRef: String(fd.get('resolutionRef') ?? '').trim(),
                    recordDate: String(fd.get('recordDate') ?? businessDate),
                    businessDate: String(fd.get('businessDate') ?? businessDate),
                    distributableProfit: String(fd.get('distributableProfit') ?? '').trim(),
                    dividendRatePct: String(fd.get('dividendRatePct') ?? '').trim(),
                    statutoryCapPct: String(fd.get('statutoryCapPct') ?? '').trim(),
                    faceValue: String(fd.get('faceValue') ?? '').trim(),
                    evidenceHash: String(fd.get('evidenceHash') ?? '').trim(),
                    termsDecisionId: String(fd.get('termsDecisionId') ?? ''),
                    decisionId: String(fd.get('decisionId') ?? ''),
                  }))
                }
              >
                <label className="workspace-field">
                  <span>{copy.customerFyCodeLabel}</span>
                  <input name="fyCode" className="form-control" required />
                </label>
                <label className="workspace-field">
                  <span>{copy.opsRequestRef}</span>
                  <input name="resolutionRef" className="form-control" required />
                </label>
                <label className="workspace-field">
                  <span>{copy.opsValueDate}</span>
                  <input name="recordDate" type="date" className="form-control" defaultValue={businessDate} required />
                </label>
                <label className="workspace-field">
                  <span>{copy.opsValueDate}</span>
                  <input name="businessDate" type="date" className="form-control" defaultValue={businessDate} required />
                </label>
                <label className="workspace-field">
                  <span>{copy.customerDistributableProfitLabel}</span>
                  <input name="distributableProfit" className="form-control" required />
                </label>
                <label className="workspace-field">
                  <span>{copy.customerDividendRatePctLabel}</span>
                  <input name="dividendRatePct" className="form-control" required />
                </label>
                <label className="workspace-field">
                  <span>{copy.customerStatutoryCapPctLabel}</span>
                  <input name="statutoryCapPct" className="form-control" required />
                </label>
                <label className="workspace-field">
                  <span>{copy.customerShareNominalValue}</span>
                  <input name="faceValue" className="form-control" defaultValue={data.shareTerms?.nominalValue ?? ''} required />
                </label>
                <label className="workspace-field">
                  <span>{copy.customerTermsDecisionLabel}</span>
                  <select name="termsDecisionId" className="form-control" required defaultValue="">
                    <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                    {activeDecisions.filter((d) => d.command === 'payDividend').map((d) => (
                      <option key={d.id} value={d.id}>{d.id.slice(0, 14)}</option>
                    ))}
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{copy.customerPostingDecisionLabel}</span>
                  <select name="decisionId" className="form-control" required defaultValue="">
                    <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                    {activeDecisions.filter((d) => d.command === 'payDividend').map((d) => (
                      <option key={d.id} value={d.id}>{d.id.slice(0, 14)}</option>
                    ))}
                  </select>
                </label>
                <label className="workspace-field workspace-field--full">
                  <span>{copy.approvalHash}</span>
                  <input name="evidenceHash" className="form-control" pattern="[a-fA-F0-9]{64}" required />
                </label>
                <div className="workspace-form-actions">
                  <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                    {copy.customerDeclareDividendBtn}
                  </button>
                </div>
              </form>
            )}
            {reviewerRole === 'maker' && data.dividends.length > 0 && (
              <form
                className="workspace-form-grid workspace-subtable"
                onSubmit={(e) =>
                  void submitFormCommand(e, (fd) => ({
                    command: 'prepareDividendBatch',
                    declarationId: String(fd.get('declarationId') ?? ''),
                    memberProfileId: String(fd.get('memberProfileId') ?? ''),
                    batchKey: String(fd.get('batchKey') ?? '').trim(),
                    businessDate: String(fd.get('businessDate') ?? businessDate),
                    taxAmount: String(fd.get('taxAmount') ?? '').trim(),
                    evidenceHash: String(fd.get('evidenceHash') ?? '').trim(),
                  }))
                }
              >
                <label className="workspace-field">
                  <span>{copy.dividendEntitlement}</span>
                  <select name="declarationId" className="form-control" required defaultValue={data.dividends[0]?.id ?? ''}>
                    {data.dividends.map((div) => (
                      <option key={div.id} value={div.id}>{div.fyCode} &middot; {div.resolutionRef}</option>
                    ))}
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{copy.memberNumber}</span>
                  <select name="memberProfileId" className="form-control" required defaultValue={data.approvedMembers[0]?.id ?? ''}>
                    {data.approvedMembers.map((m) => (
                      <option key={m.id} value={m.id}>{m.memberNumber} &middot; {m.name}</option>
                    ))}
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{copy.opsRequestRef}</span>
                  <input name="batchKey" className="form-control" required />
                </label>
                <label className="workspace-field">
                  <span>{copy.opsValueDate}</span>
                  <input name="businessDate" type="date" className="form-control" defaultValue={businessDate} required />
                </label>
                <label className="workspace-field">
                  <span>{copy.customerTaxAmountLabel}</span>
                  <input name="taxAmount" className="form-control" required />
                </label>
                <label className="workspace-field">
                  <span>{copy.approvalHash}</span>
                  <input name="evidenceHash" className="form-control" pattern="[a-fA-F0-9]{64}" required />
                </label>
                <div className="workspace-form-actions">
                  <button type="submit" className="btn btn-secondary" disabled={busy || !ready}>
                    {copy.customerPrepareDividendBatchBtn}
                  </button>
                </div>
              </form>
            )}
          </section>
          <DataTable
            copy={copy}
            rows={data.dividends}
            columns={dividendColumns}
            rowKey={(d) => d.id}
            caption={copy.dividendPayments}
            emptyTitle={copy.dividendNoEntitlements}
          />
        </div>
      )}

      {activeTab === 'governance' && (
        <CustomerSharesGovernancePanel
          copy={copy}
          busy={busy}
          ready={ready}
          businessDate={businessDate}
          reviewerRole={reviewerRole}
          authorizedCapital={data.authorizedCapital}
          applications={data.applications}
          approvedMembers={data.approvedMembers}
          bankLines={data.bankLines}
          policyDecisions={data.policyDecisions}
          sendShareCommand={sendShareCommand}
        />
      )}

      {activeTab === 'terms' && (
        <div className="workspace-grid-2">
          <section className="card workspace-panel" aria-labelledby="customer-share-terms-title">
            <div className="card-header">
              <h2 id="customer-share-terms-title">{copy.customerShareTermsTitle}</h2>
            </div>
            {reviewerRole === 'maker' && data.activePolicyVersionId && (
              <form
                className="workspace-form-grid"
                onSubmit={(e) =>
                  void submitFormCommand(e, (fd) => ({
                    command: 'proposeShareTerms',
                    policyVersionId: String(fd.get('policyVersionId') ?? ''),
                    nominalValue: String(fd.get('nominalValue') ?? '').trim(),
                    minimumFdShares: Number(fd.get('minimumFdShares') ?? 1),
                    minimumRdShares: Number(fd.get('minimumRdShares') ?? 1),
                    minimumAge: Number(fd.get('minimumAge') ?? 18),
                    evidenceHash: String(fd.get('evidenceHash') ?? '').trim(),
                  }))
                }
              >
                <input type="hidden" name="policyVersionId" value={data.activePolicyVersionId} />
                <label className="workspace-field">
                  <span>{copy.customerShareNominalValue}</span>
                  <input name="nominalValue" className="form-control" required />
                </label>
                <label className="workspace-field">
                  <span>{copy.customerMinFdShares}</span>
                  <input name="minimumFdShares" type="number" min={1} className="form-control" required />
                </label>
                <label className="workspace-field">
                  <span>{copy.customerMinRdShares}</span>
                  <input name="minimumRdShares" type="number" min={1} className="form-control" required />
                </label>
                <label className="workspace-field">
                  <span>{copy.customerMinAgeLabel}</span>
                  <input name="minimumAge" type="number" min={18} max={120} className="form-control" required />
                </label>
                <label className="workspace-field workspace-field--full">
                  <span>{copy.approvalHash}</span>
                  <input name="evidenceHash" className="form-control" pattern="[a-fA-F0-9]{64}" required />
                </label>
                <div className="workspace-form-actions">
                  <button type="submit" className="btn btn-secondary" disabled={busy || !ready}>
                    {copy.customerProposeShareTermsBtn}
                  </button>
                </div>
              </form>
            )}
            {reviewerRole === 'checker' && data.pendingShareTerms.length > 0 && (
              <div className="nidhi-table-scroll workspace-subtable">
                <table className="nidhi-table">
                  <thead>
                    <tr>
                      <th>{copy.customerShareNominalValue}</th>
                      <th>{copy.customerMinFdShares}</th>
                      <th>{copy.customerMinRdShares}</th>
                      <th>{copy.customerActionsLabel}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.pendingShareTerms.map((term) => (
                      <tr key={term.id}>
                        <td>{term.nominalValue}</td>
                        <td>{term.minimumFdShares}</td>
                        <td>{term.minimumRdShares}</td>
                        <td>
                          <form
                            className="workspace-inline-form"
                            onSubmit={(e) => {
                              e.preventDefault();
                              const decisionId = String(new FormData(e.currentTarget).get('decisionId') ?? '');
                              void sendShareCommand({ command: 'approveShareTerms', termsId: term.id, decisionId });
                            }}
                          >
                            <select name="decisionId" className="form-control" required defaultValue="">
                              <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                              {activeDecisions.filter((d) => d.command === 'approveShareTerms' && d.subjectRef === term.id).map((d) => (
                                <option key={d.id} value={d.id}>{d.id.slice(0, 14)}</option>
                              ))}
                            </select>
                            <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !ready}>
                              {copy.approveButton}
                            </button>
                          </form>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {reviewerRole === 'maker' && (
            <section className="card workspace-panel" aria-labelledby="customer-shares-policy-decision-title">
              <div className="card-header">
                <h2 id="customer-shares-policy-decision-title">{copy.customerPolicyDecisionSection}</h2>
              </div>
              <div className="workspace-form-grid">
                <label className="workspace-field">
                  <span>{copy.customerCommandLabel}</span>
                  <select
                    name="shareDecisionKind"
                    className="form-control"
                    value={decisionKind}
                    disabled={!ready}
                    onChange={(e) =>
                      setDecisionKind(
                        e.target.value as
                          | 'approveShareTerms'
                          | 'shareSubscription'
                          | 'shareAllotment'
                          | 'transferShares'
                          | 'declareDividend',
                      )
                    }
                  >
                    <option value="approveShareTerms">approveShareTerms</option>
                    <option value="shareSubscription">shareSubscription</option>
                    <option value="shareAllotment">shareAllotment</option>
                    <option value="transferShares">transferShares</option>
                    <option value="declareDividend">declareDividend</option>
                  </select>
                </label>
                {decisionKind === 'approveShareTerms' && (
                  <label className="workspace-field">
                    <span>{copy.customerShareTermsTitle}</span>
                    <select name="selectedTermsId" className="form-control" value={selectedTermsId} onChange={(e) => setSelectedTermsId(e.target.value)}>
                      <option value="">{copy.customerNone}</option>
                      {data.pendingShareTerms.map((t) => (
                        <option key={t.id} value={t.id}>{t.id.slice(0, 12)} ({t.nominalValue})</option>
                      ))}
                    </select>
                  </label>
                )}
                {(decisionKind === 'shareSubscription' || decisionKind === 'shareAllotment') && (
                  <>
                    <label className="workspace-field">
                      <span>{copy.customerShareApplicationsTitle}</span>
                      <select name="selectedAppId" className="form-control" value={selectedAppId} onChange={(e) => setSelectedAppId(e.target.value)}>
                        <option value="">{copy.customerNone}</option>
                        {data.applications.map((a) => (
                          <option key={a.id} value={a.id}>{a.memberNumber} ({a.shareCount} / {a.totalAmount})</option>
                        ))}
                      </select>
                    </label>
                    <label className="workspace-field">
                      <span>{copy.opsValueDate}</span>
                      <input name="shareDecisionDate" type="date" className="form-control" value={decisionDate} onChange={(e) => setDecisionDate(e.target.value)} />
                    </label>
                    {decisionKind === 'shareAllotment' && (
                      <label className="workspace-field workspace-field--full">
                        <span>{copy.customerResolutionHashLabel}</span>
                        <input name="shareResolutionHash" className="form-control" value={resolutionHash} onChange={(e) => setResolutionHash(e.target.value)} />
                      </label>
                    )}
                  </>
                )}
                {decisionKind === 'transferShares' && (
                  <>
                    <label className="workspace-field">
                      <span>{copy.opsRequestRef}</span>
                      <input name="xferKey" className="form-control" value={transferKey} onChange={(e) => setTransferKey(e.target.value)} />
                    </label>
                    <label className="workspace-field">
                      <span>{copy.customerFromMemberLabel}</span>
                      <select name="xferFrom" className="form-control" value={transferFromId} onChange={(e) => setTransferFromId(e.target.value)}>
                        {data.approvedMembers.map((m) => <option key={m.id} value={m.id}>{m.memberNumber} &middot; {m.name}</option>)}
                      </select>
                    </label>
                    <label className="workspace-field">
                      <span>{copy.customerToMemberLabel}</span>
                      <select name="xferTo" className="form-control" value={transferToId} onChange={(e) => setTransferToId(e.target.value)}>
                        {data.approvedMembers.map((m) => <option key={m.id} value={m.id}>{m.memberNumber} &middot; {m.name}</option>)}
                      </select>
                    </label>
                    <label className="workspace-field">
                      <span>{copy.customerShareCountLabel}</span>
                      <input name="xferShares" type="number" min={1} className="form-control" value={transferShares} onChange={(e) => setTransferShares(e.target.value)} />
                    </label>
                    <label className="workspace-field">
                      <span>{copy.remarksLabel}</span>
                      <input name="xferReason" className="form-control" value={transferReason} onChange={(e) => setTransferReason(e.target.value)} />
                    </label>
                  </>
                )}
                {decisionKind === 'declareDividend' && (
                  <>
                    <label className="workspace-field">
                      <span>{copy.customerPhaseLabel}</span>
                      <select name="divPhase" className="form-control" value={divPhase} onChange={(e) => setDivPhase(e.target.value as 'terms' | 'posting')}>
                        <option value="terms">terms</option>
                        <option value="posting">posting</option>
                      </select>
                    </label>
                    <label className="workspace-field">
                      <span>{copy.customerFyCodeLabel}</span>
                      <input name="divFyCode" className="form-control" value={divFyCode} onChange={(e) => setDivFyCode(e.target.value)} />
                    </label>
                    <label className="workspace-field">
                      <span>{copy.opsRequestRef}</span>
                      <input name="divResolutionRef" className="form-control" value={divResolutionRef} onChange={(e) => setDivResolutionRef(e.target.value)} />
                    </label>
                    <label className="workspace-field">
                      <span>{copy.opsValueDate}</span>
                      <input name="divRecordDate" type="date" className="form-control" value={divRecordDate} onChange={(e) => setDivRecordDate(e.target.value)} />
                    </label>
                    <label className="workspace-field">
                      <span>{copy.customerDistributableProfitLabel}</span>
                      <input name="divProfit" className="form-control" value={divProfit} onChange={(e) => setDivProfit(e.target.value)} />
                    </label>
                    <label className="workspace-field">
                      <span>{copy.customerDividendRatePctLabel}</span>
                      <input name="divRatePct" className="form-control" value={divRatePct} onChange={(e) => setDivRatePct(e.target.value)} />
                    </label>
                    <label className="workspace-field">
                      <span>{copy.customerStatutoryCapPctLabel}</span>
                      <input name="divCapPct" className="form-control" value={divCapPct} onChange={(e) => setDivCapPct(e.target.value)} />
                    </label>
                    <label className="workspace-field">
                      <span>{copy.customerShareNominalValue}</span>
                      <input name="divFaceValue" className="form-control" value={divFaceValue} onChange={(e) => setDivFaceValue(e.target.value)} />
                    </label>
                    <label className="workspace-field workspace-field--full">
                      <span>{copy.approvalHash}</span>
                      <input name="divEvidenceHash" className="form-control" value={divEvidenceHash} onChange={(e) => setDivEvidenceHash(e.target.value)} />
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
                  rules={decisionKind === 'declareDividend' ? ['N12', 'N13'] : ['N02', 'N03']}
                  buildTarget={() => {
                    if (decisionKind === 'approveShareTerms') {
                      return selectedTermsId ? { termsId: selectedTermsId } : null;
                    }
                    if (decisionKind === 'shareSubscription') {
                      return selectedAppId ? { applicationId: selectedAppId, businessDate: decisionDate } : null;
                    }
                    if (decisionKind === 'shareAllotment') {
                      return selectedAppId && resolutionHash.trim()
                        ? { applicationId: selectedAppId, businessDate: decisionDate, resolutionHash: resolutionHash.trim() }
                        : null;
                    }
                    if (decisionKind === 'transferShares') {
                      return transferFromId && transferToId && transferKey.trim() && transferShares.trim()
                        ? {
                            requestKey: transferKey.trim(),
                            fromMemberId: transferFromId,
                            toMemberId: transferToId,
                            shares: Number(transferShares),
                            reason: transferReason.trim(),
                          }
                        : null;
                    }
                    return divFyCode.trim() && divResolutionRef.trim() && divProfit.trim() && divEvidenceHash.trim()
                      ? {
                          phase: divPhase,
                          fyCode: divFyCode.trim(),
                          resolutionRef: divResolutionRef.trim(),
                          recordDate: divRecordDate,
                          businessDate: decisionDate,
                          distributableProfit: divProfit.trim(),
                          dividendRatePct: divRatePct.trim(),
                          statutoryCapPct: divCapPct.trim(),
                          faceValue: divFaceValue.trim(),
                          evidenceHash: divEvidenceHash.trim(),
                        }
                      : null;
                  }}
                  onRecorded={() => router.refresh()}
                />
              </div>
            </section>
          )}
        </div>
      )}

      <Drawer
        open={requestOpen}
        onClose={() => setRequestOpen(false)}
        title={copy.customerRequestSharesTitle}
        closeLabel={copy.uiClose}
      >
        <section aria-labelledby="customer-request-shares-title">
          <h3 id="customer-request-shares-title" className="sr-only">{copy.customerRequestSharesTitle}</h3>
          {data.approvedMembers.length === 0 ? (
            <p className="workspace-muted">{copy.noMembers}</p>
          ) : (
            <form
              className="workspace-form-grid"
              onSubmit={(e) =>
                void submitFormCommand(
                  e,
                  (fd) => ({
                    command: 'requestShares',
                    memberId: String(fd.get('memberId') ?? ''),
                    shareCount: Number(fd.get('shareCount') ?? 0),
                    idempotencyKey: String(fd.get('idempotencyKey') ?? '').trim(),
                  }),
                  () => setRequestOpen(false),
                )
              }
            >
              <label className="workspace-field workspace-field--full">
                <span>{copy.members}</span>
                <select name="memberId" className="form-control" required defaultValue="">
                  <option value="" disabled>{copy.customerSelectMemberLabel}</option>
                  {data.approvedMembers.map((m) => (
                    <option key={m.id} value={m.id}>{m.memberNumber} &middot; {m.name}</option>
                  ))}
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.customerShareCountLabel}</span>
                <input name="shareCount" type="number" min={1} step={1} className="form-control" required />
              </label>
              <label className="workspace-field">
                <span>{copy.opsRequestRef}</span>
                <input name="idempotencyKey" className="form-control" required minLength={4} maxLength={64} />
              </label>
              <div className="workspace-form-actions">
                <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                  {copy.customerRequestSharesBtn}
                </button>
              </div>
            </form>
          )}
        </section>
      </Drawer>

      <Drawer
        open={Boolean(certPreview)}
        onClose={() => setCertPreview(null)}
        title={certPreview ? `${copy.customerCertificateLabel} · ${certPreview.serialNumber}` : ''}
        wide
        closeLabel={copy.uiClose}
      >
        {certPreview && (
          <ReceiptTemplate
            copy={copy}
            companyName={copy.customerNavShares}
            branchName={activeBranchId}
            documentType={copy.customerCertificateLabel}
            reference={certPreview.serialNumber}
            effectiveDate={certPreview.issuedAt}
            status={certPreview.status}
            summaryItems={[
              { label: copy.memberNumber, value: `${certPreview.memberNumber} · ${certPreview.memberName}` },
              { label: copy.customerShareCountLabel, value: `${certPreview.shareCount} (${certPreview.distinctiveFrom}–${certPreview.distinctiveTo})` },
              { label: copy.fileChecksum, value: <code>{certPreview.artifactHash}</code> },
            ]}
          />
        )}
      </Drawer>
    </div>
  );
}
