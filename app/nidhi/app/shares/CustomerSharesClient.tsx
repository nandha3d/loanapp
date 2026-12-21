'use client';

import { formRequestKey, useWorkflowRequestKey } from '@/components/nidhi/workflow/requestKey';

import { useMemo, useState, useSyncExternalStore, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import EmbeddedComplianceSubmitter from '@/components/nidhi/workflow/EmbeddedComplianceSubmitter';
import CustomerSharesGovernancePanel from './CustomerSharesGovernancePanel';
import {
  ActionButton,
  DashboardIllustration,
  DataTable,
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
import ShareCertificateTemplate, { type ShareCertificateViewModel } from '@/components/nidhi/ShareCertificateTemplate';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_SHARES_API_PATH } from '@/lib/nidhi/edition';

import { SHARE_PAYMENT_CONDITIONS } from '@/lib/nidhi/membership/onboardingContract';
import { paymentConditionLabel } from '@/app/nidhi/app/members/onboardingUi';
import ShareTransactionWorkspace, { type ShareApplicationItem } from './ShareTransactionWorkspace';

const subscribeToHydration = () => () => {};

type ShareTermsRevisionRow = {
  id: string;
  policyVersionId: string;
  revisionNumber: number;
  status: 'approved' | 'superseded' | 'returned' | 'pending_approval';
  nominalValue: string;
  minimumAdmissionShares: number;
  minimumFdShares: number;
  minimumRdShares: number;
  minimumSavingsShares: number;
  minimumAge: number;
  sharePaymentCondition: string;
  effectiveFrom: string | null;
  changeSummary: string | null;
  supersedesId: string | null;
  isSyntheticTraining: boolean;
  approvedAt: string | null;
  returnReason: string | null;
  returnedAt: string | null;
  createdAt: string;
};

type SharesData = {
  shareTerms: {
    id: string;
    revisionNumber?: number;
    nominalValue: string;
    minimumAdmissionShares?: number;
    minimumFdShares: number;
    minimumRdShares: number;
    minimumSavingsShares?: number;
    minimumAge: number;
    sharePaymentCondition?: string;
    effectiveFrom?: string | null;
    changeSummary?: string | null;
    isSyntheticTraining?: boolean;
    approvedAt?: string | null;
    policyVersionCode?: string | null;
  } | null;
  activePolicyHasShareTerms?: boolean;
  hasPendingShareTerms?: boolean;
  pendingShareTerms: ShareTermsRevisionRow[];
  shareTermsHistory?: ShareTermsRevisionRow[];
  statutoryComparison?: Array<{ controlClass: string; label: string; statutoryCap: string; companyCap: string }>;
  statutoryBaseline?: {
    minNominalValue: string;
    minAge: number;
    minAdmissionShares: number;
    minFdShares: number;
    minRdShares: number;
    minSavingsShares: number;
  };
  activePolicyVersionId: string | null;
  activePolicyVersionCode?: string | null;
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
  bankAccounts?: { id: string; name: string; bankName: string; accountNo: string }[];
  metricsSummary?: {
    allottedShares: number;
    paidUpCapital: string;
    pendingSubscriptionsCount: number;
    pendingSubscriptionsAmount: string;
    paymentsReceivedCount: number;
    paymentsReceivedAmount: string;
    historicalReceiptsCount?: number;
    historicalReceiptsAmount?: string;
    pendingAllotmentsCount: number;
    pendingAllotmentsAmount: string;
    activeCertificatesCount?: number;
    reconciledWithRegister?: boolean;
  };
  approvedMembers: {
    id: string;
    memberNumber: string;
    name: string;
    customerCode: string;
    membershipStatus?: string;
    existingShares?: number;
    verifiedNominees?: number;
    admissionDeficit?: number;
    savingsDeficit?: number;
    fdDeficit?: number;
    rdDeficit?: number;
  }[];
  applications: ShareApplicationItem[];
  certificates: {
    id: string;
    allotmentId: string;
    serialNumber: string;
    range: string;
    shareCount: number;
    templateVersion?: string;
    verificationRef?: string;
    companyName?: string;
    companyCin?: string | null;
    companyAddress?: string | null;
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

type CertificatePreview = ShareCertificateViewModel;

type SharesTab = 'applications' | 'holdings' | 'transfers' | 'dividends' | 'governance' | 'terms';

export default function CustomerSharesClient({
  copy,
  language,
  activeBranchId,
  businessDate,
  reviewerRole,
  data,
  scopeSubtitle,
  initialMember,
  initialShares,
  initialAppId,
}: {
  copy: typeof en.nidhi;
  language: string;
  activeBranchId: string;
  businessDate: string;
  reviewerRole: 'maker' | 'checker' | null;
  scopeSubtitle?: string;
  initialMember?: string;
  initialShares?: number;
  initialAppId?: string;
  data: SharesData;
}) {
  const router = useRouter();
  const ready = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const [activeTab, setActiveTab] = useState<SharesTab>('applications');
  const [requestOpen, setRequestOpen] = useState(Boolean(initialMember));
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();
  const [certPreview, setCertPreview] = useState<CertificatePreview | null>(null);
  const [selectedTermsId, setSelectedTermsId] = useState(data.pendingShareTerms[0]?.id ?? '');
  const [termsReturnNotes, setTermsReturnNotes] = useState('');
  const historyList = useMemo(() => data.shareTermsHistory ?? [], [data.shareTermsHistory]);
  const [compareLeftId, setCompareLeftId] = useState(historyList[1]?.id ?? historyList[0]?.id ?? '');
  const [compareRightId, setCompareRightId] = useState(historyList[0]?.id ?? '');
  const latestRevision = historyList[0] ?? data.shareTerms;
  const [userSelectedAppId, setUserSelectedAppId] = useState<string | null>(null);
  const selectedAppId = userSelectedAppId ?? initialAppId ?? data.applications[0]?.id ?? '';
  const setSelectedAppId = (id: string) => setUserSelectedAppId(id);
  const decisionDate = businessDate;
  const transferKey = useWorkflowRequestKey();
  const wizardSubmitKey = useWorkflowRequestKey();
  const [transferFromId, setTransferFromId] = useState(data.approvedMembers[0]?.id ?? '');
  const [transferToId, setTransferToId] = useState(data.approvedMembers[1]?.id ?? '');
  const [transferShares, setTransferShares] = useState('');
  const [transferReason, setTransferReason] = useState('');
  const [divFyCode, setDivFyCode] = useState('');
  const [divResolutionRef, setDivResolutionRef] = useState('');
  const [divRecordDate, setDivRecordDate] = useState(businessDate);
  const [divProfit, setDivProfit] = useState('');
  const [divRatePct, setDivRatePct] = useState('');
  const [divCapPct, setDivCapPct] = useState('');
  const [divFaceValue, setDivFaceValue] = useState(data.shareTerms?.nominalValue ?? '');

  const numbers = new Intl.NumberFormat(language);
  const creditBankLines = useMemo(
    () => data.bankLines.filter((l) => l.direction === 'CREDIT'),
    [data.bankLines],
  );
  const selectedApp = useMemo(
    () => data.applications.find((a) => a.id === selectedAppId) ?? data.applications[0] ?? null,
    [data.applications, selectedAppId],
  );
  const [wizardMemberId, setWizardMemberId] = useState(initialMember ?? '');
  const [wizardShareCount, setWizardShareCount] = useState(initialShares ? String(initialShares) : '');
  const selectedWizardMember = useMemo(
    () => data.approvedMembers.find((m) => m.id === wizardMemberId) ?? null,
    [data.approvedMembers, wizardMemberId],
  );
  const nominalValNum = Number(data.shareTerms?.nominalValue ?? '10');
  const wizardAmount = wizardShareCount && Number(wizardShareCount) > 0
    ? (Number(wizardShareCount) * nominalValNum).toFixed(2)
    : '0.00';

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
      if (!res.ok) {
        const errCode = String(json?.error || '');
        const msg = errCode === 'NIDHI_SHARE_TERMS_CONFLICT'
          ? copy.memberOnboarding.shareTermsConflictError
          : errCode === 'NIDHI_SHARE_PAYMENT_REQUIRED'
            ? copy.memberOnboarding.paymentMissingWarning
            : errCode === 'NIDHI_BANK_AMOUNT_MISMATCH' || errCode === 'NIDHI_BANK_LINE_MISMATCH'
              ? copy.memberOnboarding.paymentMismatchWarning
              : errCode.startsWith('NIDHI_STATUTORY_BOUND_EXCEEDED')
                ? copy.memberOnboarding.statutoryViolationError + ' ' + errCode.replace('NIDHI_STATUTORY_BOUND_EXCEEDED:', '')
                : errCode || copy.readError;
        throw new Error(msg);
      }
      if (payload.command === 'requestShares' && json?.data?.id) {
        setSelectedAppId(String(json.data.id));
      }
      setNotice({ error: false, message: copy.dividendSaved });
      onSuccess?.();
      router.refresh();
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.readError });
    } finally {
      setBusy(false);
    }
  }

  async function openCertificatePreview(certificateId: string, autoPrint = false) {
    setBusy(true);
    setNotice(undefined);
    try {
      const res = await fetch(`${NIDHI_CUSTOMER_SHARES_API_PATH}?certificateId=${encodeURIComponent(certificateId)}`, {
        headers: { 'x-branch-id': activeBranchId },
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        const errCode = String(json?.error || '');
        const msg = errCode === 'NIDHI_SHARE_TERMS_CONFLICT'
          ? copy.memberOnboarding.shareTermsConflictError
          : errCode === 'NIDHI_SHARE_PAYMENT_REQUIRED'
            ? copy.memberOnboarding.paymentMissingWarning
            : errCode === 'NIDHI_BANK_AMOUNT_MISMATCH'
              ? copy.memberOnboarding.paymentMismatchWarning
              : errCode.startsWith('NIDHI_STATUTORY_BOUND_EXCEEDED')
                ? copy.memberOnboarding.statutoryViolationError + ' ' + errCode.replace('NIDHI_STATUTORY_BOUND_EXCEEDED:', '')
                : errCode || copy.readError;
        throw new Error(msg);
      }
      setCertPreview(json.data as CertificatePreview);
      if (autoPrint && typeof window !== 'undefined') {
        window.setTimeout(() => window.print(), 250);
      }
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.readError });
    } finally {
      setBusy(false);
    }
  }

  async function submitFormCommand(
    event: FormEvent<HTMLFormElement>,
    buildPayload: (fd: FormData, form: HTMLFormElement) => Record<string, unknown>,
    onSuccess?: () => void,
  ) {
    event.preventDefault();
    const form = event.currentTarget;
    await sendShareCommand(buildPayload(new FormData(form), form), () => {
      form.reset();
      onSuccess?.();
    });
  }

  const summary = data.metricsSummary;
  const inr = (val: string | number) =>
    new Intl.NumberFormat(language, { style: 'currency', currency: 'INR' }).format(Number(val || 0));
  const metrics: MetricItem[] = summary
    ? [
        { id: 'allotted-shares', label: copy.memberOnboarding.allottedSharesMetric, value: numbers.format(summary.allottedShares), icon: 'pie_chart' },
        { id: 'paid-up-capital', label: copy.memberOnboarding.paidUpCapitalMetric, value: inr(summary.paidUpCapital), icon: 'account_balance_wallet' },
        { id: 'pending-subscriptions', label: copy.memberOnboarding.pendingSubscriptionsMetric, value: `${numbers.format(summary.pendingSubscriptionsCount)} (${inr(summary.pendingSubscriptionsAmount)})`, icon: 'pending_actions' },
        {
          id: 'payments-received',
          label: `${copy.memberOnboarding.paymentsReceivedMetric} (${copy.shareCertificate.awaitingAllotmentNote})`,
          value: `${numbers.format(summary.paymentsReceivedCount)} (${inr(summary.paymentsReceivedAmount)})`,
          icon: 'payments',
        },
        { id: 'pending-allotments', label: copy.memberOnboarding.pendingAllotmentsMetric, value: `${numbers.format(summary.pendingAllotmentsCount)} (${inr(summary.pendingAllotmentsAmount)})`, icon: 'verified' },
        {
          id: 'active-certificates',
          label: copy.shareCertificate.activeCertificatesMetric,
          value: numbers.format(summary.activeCertificatesCount ?? data.certificates.filter((c) => c.status === 'ACTIVE').length),
          icon: 'workspace_premium',
        },
      ]
    : [
        { id: 'share-capital', label: copy.shares, value: inr(0), icon: 'pie_chart' },
        { id: 'pending-apps', label: copy.customerShareApplicationsTitle, value: '0', icon: 'pending_actions' },
        { id: 'certificates', label: copy.shareCertificate.activeCertificatesMetric, value: numbers.format(data.certificates.length), icon: 'workspace_premium' },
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
                      settlementLineId: String(fd.get('settlementLineId') ?? ''),
                      workflowRequestId: app.subscriptionWorkflow?.id,
                    });
                  }}
                >
                  <input name="businessDate" type="date" className="form-control" defaultValue={businessDate} required />
                  <select name="settlementLineId" className="form-control" required defaultValue={app.matchedBankLine?.id ?? ''}>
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
                      workflowRequestId: app.allotmentWorkflow?.id,
                    });
                  }}
                >
                  <input name="businessDate" type="date" className="form-control" defaultValue={businessDate} required />
                  <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !ready}>
                    {copy.customerAllotSharesBtn}
                  </button>
                </form>
              );
            }
            if (app.certificate) {
              return (
                <div className="workspace-row-actions">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={busy || !ready}
                    onClick={() => void openCertificatePreview(app.certificate!.id, false)}
                  >
                    {copy.shareCertificate.viewCertificateBtn}
                  </button>
                  <a
                    className="btn btn-secondary btn-sm"
                    href={`${NIDHI_CUSTOMER_SHARES_API_PATH}?certificateId=${encodeURIComponent(app.certificate.id)}&download=1`}
                  >
                    {copy.memberOnboarding.download}
                  </a>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={busy || !ready}
                    onClick={() => void openCertificatePreview(app.certificate!.id, true)}
                  >
                    {copy.uiPrint}
                  </button>
                </div>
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
        <div className="workspace-row-actions">
          <button type="button" className="btn btn-secondary btn-sm" disabled={busy || !ready} onClick={() => void openCertificatePreview(c.id, false)}>
            {copy.shareCertificate.viewCertificateBtn}
          </button>
          <a
            className="btn btn-secondary btn-sm"
            href={`${NIDHI_CUSTOMER_SHARES_API_PATH}?certificateId=${encodeURIComponent(c.id)}&download=1`}
          >
            {copy.memberOnboarding.download}
          </a>
          <button type="button" className="btn btn-secondary btn-sm" disabled={busy || !ready} onClick={() => void openCertificatePreview(c.id, true)}>
            {copy.uiPrint}
          </button>
        </div>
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
        as="h1"
        variant="banner"
        size="sm"
        title={copy.customerNavShares}
        subtitle={
          data.shareTerms
            ? `${scopeSubtitle ? `${scopeSubtitle} · ` : ''}${copy.customerShareNominalValue}: ${data.shareTerms.nominalValue}`
            : scopeSubtitle
        }
        leading={<DashboardIllustration variant="growth-coins" size="sm" />}
        actions={reviewerRole === 'maker' ? (
          <ActionButton type="button" variant="primary-pill" size="sm" icon="add_circle" disabled={!ready} onClick={() => setRequestOpen(true)}>
            {copy.customerRequestSharesTitle}
          </ActionButton>
        ) : undefined}
      />

      {notice && <InlineNotice tone={notice.error ? 'danger' : 'success'} message={notice.message} />}

      <MetricStrip variant="wave-compact" size="sm" items={metrics} ariaLabel={copy.shares} />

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
        <div className="workspace-stack">
          <ShareTransactionWorkspace
            copy={copy}
            language={language}
            activeBranchId={activeBranchId}
            businessDate={businessDate}
            reviewerRole={reviewerRole}
            applications={data.applications}
            selectedAppId={selectedApp?.id ?? ''}
            onSelectAppId={setSelectedAppId}
            bankAccounts={data.bankAccounts ?? []}
            busy={busy}
            ready={ready}
            sendShareCommand={sendShareCommand}
            onViewCertificate={(id, autoPrint) => void openCertificatePreview(id, Boolean(autoPrint))}
          />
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
        </div>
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
                    fromMemberId: String(fd.get('fromMemberId') ?? ''),
                    toMemberId: String(fd.get('toMemberId') ?? ''),
                    shares: Number(fd.get('shares') ?? 1),
                    reason: String(fd.get('reason') ?? '').trim(),
                  }))
                }
              >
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
                <div className="workspace-form-actions">
                  <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                    {copy.customerExecuteTransferBtn}
                  </button>
                </div>
              </form>
            ) : (
              <div className="workspace-stack">
                <div className="workspace-form-grid">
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
                  <label className="workspace-field workspace-field--full">
                    <span>{copy.remarksLabel}</span>
                    <input name="xferReason" className="form-control" value={transferReason} onChange={(e) => setTransferReason(e.target.value)} />
                  </label>
                </div>
                {transferKey.trim() && transferFromId && transferToId && transferShares.trim() && (
                  <EmbeddedComplianceSubmitter
                    copy={copy}
                    language={language}
                    activeBranchId={activeBranchId}
                    reviewerRole={reviewerRole}
                    targetKind="transferShares"
                    businessRef={data.approvedMembers.find((m) => m.id === transferFromId)?.memberNumber}
                    amount={transferShares}
                    target={{
                      requestKey: transferKey.trim(),
                      fromMemberId: transferFromId,
                      toMemberId: transferToId,
                      shares: Number(transferShares),
                      reason: transferReason.trim(),
                    }}
                    title={copy.customerShareTransferTitle}
                    onRecorded={() => router.refresh()}
                  />
                )}
              </div>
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
                <div className="workspace-form-actions">
                  <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                    {copy.customerDeclareDividendBtn}
                  </button>
                </div>
              </form>
            )}
            {reviewerRole === 'maker' && (
              <div className="workspace-stack">
                <div className="workspace-form-grid">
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
                </div>
                {divFyCode.trim() && divResolutionRef.trim() && divProfit.trim() && (
                  <EmbeddedComplianceSubmitter
                    copy={copy}
                    language={language}
                    activeBranchId={activeBranchId}
                    reviewerRole={reviewerRole}
                    targetKind="declareDividend"
                    businessRef={divResolutionRef.trim()}
                    amount={divProfit.trim()}
                    target={{
                      fyCode: divFyCode.trim(),
                      resolutionRef: divResolutionRef.trim(),
                      recordDate: divRecordDate,
                      businessDate: decisionDate,
                      distributableProfit: divProfit.trim(),
                      dividendRatePct: divRatePct.trim(),
                      statutoryCapPct: divCapPct.trim(),
                      faceValue: divFaceValue.trim(),
                    }}
                    title={copy.customerDeclareDividendBtn}
                    onRecorded={() => router.refresh()}
                  />
                )}
              </div>
            )}
            {reviewerRole === 'maker' && data.dividends.length > 0 && (
              <form
                className="workspace-form-grid workspace-subtable"
                onSubmit={(e) =>
                  void submitFormCommand(e, (fd, form) => ({
                    command: 'prepareDividendBatch',
                    declarationId: String(fd.get('declarationId') ?? ''),
                    memberProfileId: String(fd.get('memberProfileId') ?? ''),
                    batchKey: formRequestKey(form),
                    businessDate: String(fd.get('businessDate') ?? businessDate),
                    taxAmount: String(fd.get('taxAmount') ?? '').trim(),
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
                  <span>{copy.opsValueDate}</span>
                  <input name="businessDate" type="date" className="form-control" defaultValue={businessDate} required />
                </label>
                <label className="workspace-field">
                  <span>{copy.customerTaxAmountLabel}</span>
                  <input name="taxAmount" className="form-control" required />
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
          sendShareCommand={sendShareCommand}
        />
      )}

      {activeTab === 'terms' && (
        <div className="workspace-stack">
        <div className="workspace-grid-2">
          <section className="card workspace-panel" aria-labelledby="customer-share-terms-title">
            <div className="card-header">
              <div>
                <h2 id="customer-share-terms-title">{copy.customerShareTermsTitle}</h2>
                {data.shareTerms?.isSyntheticTraining && (
                  <span className="badge badge-pending">{copy.memberOnboarding.syntheticPolicyBadge}</span>
                )}
              </div>
              {data.shareTerms && (
                <StatusBadge
                  status="APPROVED"
                  label={`${copy.policyApproved} · ${copy.memberOnboarding.shareTermsRevisionLabel} ${data.shareTerms.revisionNumber ?? 1}`}
                />
              )}
            </div>
            {data.shareTerms && (
              <>
                <p className="workspace-muted">{copy.memberOnboarding.shareTermsAlreadyApprovedNote}</p>
                <dl className="workspace-kv-list workspace-subtable">
                  <div><dt>{copy.customerShareNominalValue}</dt><dd>{data.shareTerms.nominalValue}</dd></div>
                  <div><dt>{copy.customerMinAgeLabel}</dt><dd>{data.shareTerms.minimumAge}</dd></div>
                  <div><dt>{copy.memberOnboarding.admissionShares}</dt><dd>{data.shareTerms.minimumAdmissionShares ?? 0}</dd></div>
                  <div><dt>{copy.customerMinFdShares}</dt><dd>{data.shareTerms.minimumFdShares}</dd></div>
                  <div><dt>{copy.customerMinRdShares}</dt><dd>{data.shareTerms.minimumRdShares}</dd></div>
                  <div><dt>{copy.memberOnboarding.minimumSavingsSharesLabel}</dt><dd>{data.shareTerms.minimumSavingsShares ?? 1}</dd></div>
                  <div><dt>{copy.memberOnboarding.sharePaymentConditionLabel}</dt><dd>{paymentConditionLabel(copy, data.shareTerms.sharePaymentCondition)}</dd></div>
                  {data.shareTerms.effectiveFrom && <div><dt>{copy.memberOnboarding.shareTermsEffectiveFrom}</dt><dd>{data.shareTerms.effectiveFrom}</dd></div>}
                  {data.shareTerms.policyVersionCode && <div><dt>{copy.versionLabel}</dt><dd>{data.shareTerms.policyVersionCode}</dd></div>}
                  {data.shareTerms.approvedAt && <div><dt>{copy.memberOnboarding.termsApprovedOnLabel}</dt><dd>{data.shareTerms.approvedAt}</dd></div>}
                </dl>
              </>
            )}

            {(data.statutoryComparison?.length ?? 0) > 0 && (
              <div className="workspace-subtable">
                <h3>{copy.memberOnboarding.statutoryVsCompanyTitle}</h3>
                <div className="nidhi-table-scroll">
                  <table className="nidhi-table">
                    <thead>
                      <tr>
                        <th>{copy.wp29RuleOrControlCol}</th>
                        <th>{copy.memberOnboarding.statutoryLimitCol}</th>
                        <th>{copy.memberOnboarding.companyLimitCol}</th>
                        <th>{copy.memberOnboarding.controlClassCol}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.statutoryComparison!.map((row) => (
                        <tr key={row.label}>
                          <td>{row.label}</td>
                          <td>{row.statutoryCap}</td>
                          <td>{row.companyCap}</td>
                          <td>
                            <StatusBadge
                              status={row.controlClass === 'COMPANY_POLICY' ? 'PENDING' : 'APPROVED'}
                              label={row.controlClass === 'COMPANY_POLICY' ? copy.memberOnboarding.companyPolicyTag : copy.memberOnboarding.statutoryRuleTag}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {reviewerRole === 'maker' && data.activePolicyVersionId && !data.hasPendingShareTerms && (
              <form
                className="workspace-form-grid workspace-subtable"
                onSubmit={(e) =>
                  void submitFormCommand(e, (fd) => ({
                    command: 'proposeShareTerms',
                    policyVersionId: String(fd.get('policyVersionId') ?? ''),
                    nominalValue: String(fd.get('nominalValue') ?? '').trim(),
                    minimumAdmissionShares: Number(fd.get('minimumAdmissionShares') ?? 0),
                    minimumFdShares: Number(fd.get('minimumFdShares') ?? 10),
                    minimumRdShares: Number(fd.get('minimumRdShares') ?? 1),
                    minimumSavingsShares: Number(fd.get('minimumSavingsShares') ?? 1),
                    minimumAge: Number(fd.get('minimumAge') ?? 18),
                    sharePaymentCondition: String(fd.get('sharePaymentCondition') ?? 'NONE_AT_ADMISSION'),
                    effectiveFrom: String(fd.get('effectiveFrom') ?? businessDate),
                    changeSummary: String(fd.get('changeSummary') ?? '').trim() || undefined,
                    ...(data.shareTerms ? { supersedesId: data.shareTerms.id } : {}),
                  }))
                }
              >
                <input type="hidden" name="policyVersionId" value={data.activePolicyVersionId} />
                <label className="workspace-field">
                  <span>{copy.customerShareNominalValue}</span>
                  <input name="nominalValue" className="form-control" defaultValue={latestRevision?.nominalValue ?? '10.00'} required />
                </label>
                <label className="workspace-field">
                  <span>{copy.customerMinAgeLabel}</span>
                  <input name="minimumAge" type="number" min={1} max={120} className="form-control" defaultValue={latestRevision?.minimumAge ?? 18} required />
                </label>
                <label className="workspace-field">
                  <span>{copy.memberOnboarding.admissionShares}</span>
                  <input name="minimumAdmissionShares" type="number" min={0} max={100000} className="form-control" defaultValue={latestRevision?.minimumAdmissionShares ?? 0} required />
                </label>
                <label className="workspace-field">
                  <span>{copy.customerMinFdShares}</span>
                  <input name="minimumFdShares" type="number" min={1} className="form-control" defaultValue={latestRevision?.minimumFdShares ?? 10} required />
                </label>
                <label className="workspace-field">
                  <span>{copy.customerMinRdShares}</span>
                  <input name="minimumRdShares" type="number" min={1} className="form-control" defaultValue={latestRevision?.minimumRdShares ?? 1} required />
                </label>
                <label className="workspace-field">
                  <span>{copy.memberOnboarding.minimumSavingsSharesLabel}</span>
                  <input name="minimumSavingsShares" type="number" min={1} className="form-control" defaultValue={latestRevision?.minimumSavingsShares ?? 1} required />
                </label>
                <label className="workspace-field workspace-field--full">
                  <span>{copy.memberOnboarding.sharePaymentConditionLabel}</span>
                  <select name="sharePaymentCondition" className="form-control" defaultValue={latestRevision?.sharePaymentCondition ?? 'NONE_AT_ADMISSION'}>
                    {SHARE_PAYMENT_CONDITIONS.map((cond) => (
                      <option key={cond} value={cond}>{paymentConditionLabel(copy, cond)}</option>
                    ))}
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{copy.memberOnboarding.shareTermsEffectiveFrom}</span>
                  <input name="effectiveFrom" type="date" className="form-control" defaultValue={latestRevision?.effectiveFrom ?? businessDate} required />
                </label>
                <label className="workspace-field">
                  <span>{copy.memberOnboarding.shareTermsChangeSummary}</span>
                  <input name="changeSummary" className="form-control" maxLength={300} />
                </label>
                <div className="workspace-form-actions">
                  <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                    {data.activePolicyHasShareTerms ? copy.memberOnboarding.shareTermsProposeRevision : copy.customerProposeShareTermsBtn}
                  </button>
                </div>
              </form>
            )}

            {reviewerRole === 'checker' && data.pendingShareTerms.length > 0 && (
              <div className="nidhi-table-scroll workspace-subtable">
                <label className="workspace-field">
                  <span>{copy.notesLabel}</span>
                  <input
                    className="form-control"
                    value={termsReturnNotes}
                    maxLength={300}
                    onChange={(e) => setTermsReturnNotes(e.target.value)}
                    placeholder={copy.wp28ReturnReasonRequired}
                  />
                </label>
                <table className="nidhi-table">
                  <thead>
                    <tr>
                      <th>{copy.memberOnboarding.shareTermsRevisionLabel}</th>
                      <th>{copy.customerShareNominalValue}</th>
                      <th>{copy.customerMinAgeLabel}</th>
                      <th>{copy.memberOnboarding.admissionShares}</th>
                      <th>{copy.customerMinFdShares}</th>
                      <th>{copy.customerMinRdShares}</th>
                      <th>{copy.memberOnboarding.minimumSavingsSharesLabel}</th>
                      <th>{copy.customerActionsLabel}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.pendingShareTerms.map((term) => (
                      <tr key={term.id}>
                        <td>#{term.revisionNumber}</td>
                        <td>{term.nominalValue}</td>
                        <td>{term.minimumAge}</td>
                        <td>{term.minimumAdmissionShares}</td>
                        <td>{term.minimumFdShares}</td>
                        <td>{term.minimumRdShares}</td>
                        <td>{term.minimumSavingsShares}</td>
                        <td>
                          <div className="workspace-row-actions">
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              disabled={busy || !ready}
                              onClick={() => void sendShareCommand({ command: 'approveShareTerms', termsId: term.id })}
                            >
                              {copy.approveButton}
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              disabled={busy || !ready || termsReturnNotes.trim().length < 8}
                              onClick={() => void sendShareCommand({ command: 'returnShareTerms', termsId: term.id, remarks: termsReturnNotes })}
                            >
                              {copy.memberOnboarding.shareTermsReturnBtn}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {reviewerRole === 'maker' && data.pendingShareTerms.length > 0 && (
            <section className="card workspace-panel" aria-labelledby="customer-share-terms-submit-title">
              <div className="card-header">
                <h2 id="customer-share-terms-submit-title">{copy.wp28SubmitForReviewBtn}</h2>
              </div>
              <div className="workspace-form-grid">
                <label className="workspace-field workspace-field--full">
                  <span>{copy.customerShareTermsTitle}</span>
                  <select
                    name="selectedTermsId"
                    className="form-control"
                    value={selectedTermsId}
                    onChange={(e) => setSelectedTermsId(e.target.value)}
                  >
                    <option value="">{copy.customerNone}</option>
                    {data.pendingShareTerms.map((t) => (
                      <option key={t.id} value={t.id}>
                        #{t.revisionNumber} · {t.nominalValue} (Adm {t.minimumAdmissionShares} / FD {t.minimumFdShares} / RD {t.minimumRdShares} / Sav {t.minimumSavingsShares})
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {selectedTermsId && (
                <div className="workspace-subtable">
                  <EmbeddedComplianceSubmitter
                    copy={copy}
                    language={language}
                    activeBranchId={activeBranchId}
                    reviewerRole={reviewerRole}
                    targetKind="approveShareTerms"
                    businessRef={selectedTermsId}
                    target={{ termsId: selectedTermsId }}
                    title={copy.customerShareTermsTitle}
                    onRecorded={() => router.refresh()}
                  />
                </div>
              )}
            </section>
          )}
        </div>

        {historyList.length >= 2 && (() => {
          const left = historyList.find((r) => r.id === compareLeftId) ?? historyList[1];
          const right = historyList.find((r) => r.id === compareRightId) ?? historyList[0];
          const compareFields: [string, string | number | null, string | number | null][] = [
            [copy.customerShareNominalValue, left.nominalValue, right.nominalValue],
            [copy.customerMinAgeLabel, left.minimumAge, right.minimumAge],
            [copy.memberOnboarding.admissionShares, left.minimumAdmissionShares, right.minimumAdmissionShares],
            [copy.customerMinFdShares, left.minimumFdShares, right.minimumFdShares],
            [copy.customerMinRdShares, left.minimumRdShares, right.minimumRdShares],
            [copy.memberOnboarding.minimumSavingsSharesLabel, left.minimumSavingsShares, right.minimumSavingsShares],
            [copy.memberOnboarding.sharePaymentConditionLabel, paymentConditionLabel(copy, left.sharePaymentCondition), paymentConditionLabel(copy, right.sharePaymentCondition)],
            [copy.memberOnboarding.shareTermsStatusLabel, left.status, right.status],
          ];
          return (
            <section className="card workspace-panel" aria-labelledby="customer-share-terms-compare-title">
              <div className="card-header">
                <h2 id="customer-share-terms-compare-title">{copy.memberOnboarding.shareTermsCompareTitle}</h2>
              </div>
              <div className="workspace-form-grid">
                <label className="workspace-field">
                  <span>{copy.memberOnboarding.shareTermsCompareLeft}</span>
                  <select className="form-control" value={left.id} onChange={(e) => setCompareLeftId(e.target.value)}>
                    {historyList.map((r) => <option key={r.id} value={r.id}>#{r.revisionNumber} ({r.status})</option>)}
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{copy.memberOnboarding.shareTermsCompareRight}</span>
                  <select className="form-control" value={right.id} onChange={(e) => setCompareRightId(e.target.value)}>
                    {historyList.map((r) => <option key={r.id} value={r.id}>#{r.revisionNumber} ({r.status})</option>)}
                  </select>
                </label>
              </div>
              <div className="nidhi-table-scroll workspace-subtable">
                <table className="nidhi-table">
                  <thead>
                    <tr>
                      <th>{copy.wp29RuleOrControlCol}</th>
                      <th>#{left.revisionNumber} ({left.status})</th>
                      <th>#{right.revisionNumber} ({right.status})</th>
                    </tr>
                  </thead>
                  <tbody>
                    {compareFields.map(([label, v1, v2]) => (
                      <tr key={label}>
                        <td>{label}</td>
                        <td>{String(v1 ?? '—')}</td>
                        <td>{String(v2 ?? '—')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          );
        })()}

        {historyList.length > 0 && (
          <section className="card workspace-panel" aria-labelledby="customer-share-terms-history-title">
            <div className="card-header">
              <h2 id="customer-share-terms-history-title">{copy.memberOnboarding.shareTermsHistoryTitle}</h2>
            </div>
            <div className="nidhi-table-scroll">
              <table className="nidhi-table">
                <thead>
                  <tr>
                    <th>{copy.memberOnboarding.shareTermsRevisionLabel}</th>
                    <th>{copy.statusLabel}</th>
                    <th>{copy.customerShareNominalValue}</th>
                    <th>{copy.customerMinAgeLabel}</th>
                    <th>{copy.memberOnboarding.admissionShares}</th>
                    <th>{copy.customerMinFdShares}</th>
                    <th>{copy.customerMinRdShares}</th>
                    <th>{copy.memberOnboarding.minimumSavingsSharesLabel}</th>
                    <th>{copy.memberOnboarding.sharePaymentConditionLabel}</th>
                    <th>{copy.notesLabel}</th>
                  </tr>
                </thead>
                <tbody>
                  {historyList.map((rev) => (
                    <tr key={rev.id}>
                      <td>
                        #{rev.revisionNumber}
                        {rev.isSyntheticTraining && <div><small>{copy.memberOnboarding.syntheticPolicyBadge}</small></div>}
                      </td>
                      <td>
                        <StatusBadge
                          status={rev.status === 'approved' ? 'APPROVED' : rev.status === 'returned' ? 'RETURNED' : 'PENDING'}
                          label={rev.status}
                        />
                      </td>
                      <td>{rev.nominalValue}</td>
                      <td>{rev.minimumAge}</td>
                      <td>{rev.minimumAdmissionShares}</td>
                      <td>{rev.minimumFdShares}</td>
                      <td>{rev.minimumRdShares}</td>
                      <td>{rev.minimumSavingsShares}</td>
                      <td>{paymentConditionLabel(copy, rev.sharePaymentCondition)}</td>
                      <td>{rev.returnReason ?? rev.changeSummary ?? rev.approvedAt ?? rev.createdAt}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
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
          {data.shareTerms && (
            <dl className="workspace-kv-list workspace-subtable">
              <div><dt>{copy.customerShareNominalValue}</dt><dd>{data.shareTerms.nominalValue}</dd></div>
              <div><dt>{copy.customerMinFdShares}</dt><dd>{data.shareTerms.minimumFdShares}</dd></div>
              <div><dt>{copy.customerMinRdShares}</dt><dd>{data.shareTerms.minimumRdShares}</dd></div>
            </dl>
          )}
          {data.approvedMembers.length === 0 ? (
            <p className="workspace-muted">{copy.noMembers}</p>
          ) : (
            <form
              className="workspace-form-grid"
              onSubmit={(e) =>
                void submitFormCommand(
                  e,
                  (fd, form) => ({
                    command: 'requestShares',
                    memberId: String(fd.get('memberId') ?? ''),
                    shareCount: Number(fd.get('shareCount') ?? 0),
                    idempotencyKey: formRequestKey(form),
                  }),
                  () => setRequestOpen(false),
                )
              }
            >
              <label className="workspace-field workspace-field--full">
                <span>{copy.members}</span>
                <select
                  name="memberId"
                  className="form-control"
                  required
                  value={wizardMemberId}
                  onChange={(e) => setWizardMemberId(e.target.value)}
                >
                  <option value="" disabled>{copy.customerSelectMemberLabel}</option>
                  {data.approvedMembers.map((m) => (
                    <option key={m.id} value={m.id}>{m.memberNumber} &middot; {m.name}</option>
                  ))}
                </select>
              </label>
              {selectedWizardMember && (
                <div className="workspace-field workspace-field--full member-document">
                  <dl className="workspace-kv-list">
                    <div><dt>{copy.memberOnboarding.existingHoldingsShort}</dt><dd>{selectedWizardMember.existingShares ?? 0}</dd></div>
                    <div><dt>{copy.memberOnboarding.deficitAdmission}</dt><dd>{selectedWizardMember.admissionDeficit ?? 0}</dd></div>
                    <div><dt>{copy.memberOnboarding.deficitSavings}</dt><dd>{selectedWizardMember.savingsDeficit ?? 0}</dd></div>
                    <div><dt>{copy.memberOnboarding.deficitFd}</dt><dd>{selectedWizardMember.fdDeficit ?? 0}</dd></div>
                    <div><dt>{copy.memberOnboarding.deficitRd}</dt><dd>{selectedWizardMember.rdDeficit ?? 0}</dd></div>
                    <div><dt>{copy.memberOnboarding.calculatedSubAmount}</dt><dd><strong>{wizardAmount}</strong></dd></div>
                  </dl>
                  <div className="workspace-row-actions">
                    {(selectedWizardMember.fdDeficit ?? 0) > 0 && (
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setWizardShareCount(String(selectedWizardMember.fdDeficit))}>
                        {copy.memberOnboarding.deficitFd}: +{selectedWizardMember.fdDeficit}
                      </button>
                    )}
                    {(selectedWizardMember.rdDeficit ?? 0) > 0 && (
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setWizardShareCount(String(selectedWizardMember.rdDeficit))}>
                        {copy.memberOnboarding.deficitRd}: +{selectedWizardMember.rdDeficit}
                      </button>
                    )}
                    {(selectedWizardMember.savingsDeficit ?? 0) > 0 && (
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setWizardShareCount(String(selectedWizardMember.savingsDeficit))}>
                        {copy.memberOnboarding.deficitSavings}: +{selectedWizardMember.savingsDeficit}
                      </button>
                    )}
                  </div>
                </div>
              )}
              <label className="workspace-field">
                <span>{copy.customerShareCountLabel}</span>
                <input
                  name="shareCount"
                  type="number"
                  min={1}
                  step={1}
                  className="form-control"
                  value={wizardShareCount}
                  onChange={(e) => setWizardShareCount(e.target.value)}
                  required
                />
              </label>
              <div className="workspace-form-actions">
                <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                  {copy.customerRequestSharesBtn}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={busy || !ready || !wizardMemberId || !(Number(wizardShareCount) > 0)}
                  onClick={() => void sendShareCommand({
                    command: 'requestShares',
                    memberId: wizardMemberId,
                    shareCount: Number(wizardShareCount),
                    idempotencyKey: wizardSubmitKey,
                    autoSubmitWorkflow: true,
                    businessDate,
                  }, () => setRequestOpen(false))}
                >
                  {copy.memberOnboarding.submitAndQueueReviewBtn}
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
          <ShareCertificateTemplate
            certificate={certPreview}
            copy={copy}
            branchName={activeBranchId}
            language={language}
            downloadHref={`${NIDHI_CUSTOMER_SHARES_API_PATH}?certificateId=${encodeURIComponent(certPreview.id)}&download=1`}
          />
        )}
      </Drawer>
    </div>
  );
}
