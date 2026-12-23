'use client';

import { formRequestKey, useWorkflowRequestKey } from '@/components/nidhi/workflow/requestKey';

import { useMemo, useState, useSyncExternalStore, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import EmbeddedComplianceSubmitter from '@/components/nidhi/workflow/EmbeddedComplianceSubmitter';
import CustomerSharesGovernancePanel from './CustomerSharesGovernancePanel';
import {
  ActionButton,
  DashboardIllustration,
  DataTable,
  FilterBar,
  InlineNotice,
  MetricStrip,
  ModalDialog,
  PageHeader,
  PanelCard,
  SectionTabs,
  StatusBadge,
  type DataColumn,
  type MetricItem,
} from '@/components/nidhi/ui';
import ShareCertificateTemplate, { type ShareCertificateViewModel } from '@/components/nidhi/ShareCertificateTemplate';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_MEMBERS_PATH, NIDHI_CUSTOMER_SHARES_API_PATH } from '@/lib/nidhi/edition';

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
    memberProfileId?: string | null;
    memberNumber?: string | null;
    memberName?: string | null;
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

function normalizeSharesTab(raw?: string): SharesTab {
  switch (raw) {
    case 'applications':
    case 'holdings':
    case 'transfers':
    case 'dividends':
    case 'governance':
    case 'terms':
      return raw;
    default:
      return 'applications';
  }
}

export default function CustomerSharesClient({
  copy,
  language,
  activeBranchId,
  activeBranchName,
  businessDate,
  reviewerRole,
  data,
  scopeSubtitle,
  initialMember,
  initialShares,
  initialAppId,
  initialTab,
}: {
  copy: typeof en.nidhi;
  language: string;
  activeBranchId: string;
  activeBranchName: string;
  businessDate: string;
  reviewerRole: 'maker' | 'checker' | null;
  scopeSubtitle?: string;
  initialMember?: string;
  initialShares?: number;
  initialAppId?: string;
  initialTab?: string;
  data: SharesData;
}) {
  const router = useRouter();
  const ready = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const [activeTab, setActiveTab] = useState<SharesTab>(normalizeSharesTab(initialTab));
  const [requestOpen, setRequestOpen] = useState(Boolean(initialMember));
  const [lifecycleModalAppId, setLifecycleModalAppId] = useState<string | null>(null);
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [declareDivModalOpen, setDeclareDivModalOpen] = useState(false);
  const [batchDivModalOpen, setBatchDivModalOpen] = useState(false);
  const [termsModalOpen, setTermsModalOpen] = useState(false);
  const [termsSeedRev, setTermsSeedRev] = useState<ShareTermsRevisionRow | null>(null);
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
        { id: 'allotted-shares', label: copy.memberOnboarding.allottedSharesMetric, value: numbers.format(summary.allottedShares), icon: 'pie_chart', onClick: () => setActiveTab('holdings') },
        { id: 'paid-up-capital', label: copy.memberOnboarding.paidUpCapitalMetric, value: inr(summary.paidUpCapital), icon: 'account_balance_wallet', onClick: () => setActiveTab('holdings') },
        { id: 'pending-subscriptions', label: copy.memberOnboarding.pendingSubscriptionsMetric, value: `${numbers.format(summary.pendingSubscriptionsCount)} (${inr(summary.pendingSubscriptionsAmount)})`, icon: 'pending_actions', onClick: () => setActiveTab('applications') },
        {
          id: 'payments-received',
          label: `${copy.memberOnboarding.paymentsReceivedMetric} (${copy.shareCertificate.awaitingAllotmentNote})`,
          value: `${numbers.format(summary.paymentsReceivedCount)} (${inr(summary.paymentsReceivedAmount)})`,
          icon: 'payments',
          onClick: () => setActiveTab('applications'),
        },
        { id: 'pending-allotments', label: copy.memberOnboarding.pendingAllotmentsMetric, value: `${numbers.format(summary.pendingAllotmentsCount)} (${inr(summary.pendingAllotmentsAmount)})`, icon: 'verified', onClick: () => setActiveTab('applications') },
        {
          id: 'active-certificates',
          label: copy.shareCertificate.activeCertificatesMetric,
          value: numbers.format(summary.activeCertificatesCount ?? data.certificates.filter((c) => c.status === 'ACTIVE').length),
          icon: 'workspace_premium',
          onClick: () => setActiveTab('holdings'),
        },
      ]
    : [
        { id: 'share-capital', label: copy.shares, value: inr(0), icon: 'pie_chart', onClick: () => setActiveTab('applications') },
        { id: 'pending-apps', label: copy.customerShareApplicationsTitle, value: '0', icon: 'pending_actions', onClick: () => setActiveTab('applications') },
        { id: 'certificates', label: copy.shareCertificate.activeCertificatesMetric, value: numbers.format(data.certificates.length), icon: 'workspace_premium', onClick: () => setActiveTab('holdings') },
        { id: 'dividends', label: copy.dividendPayments, value: numbers.format(data.dividends.length), icon: 'payments', onClick: () => setActiveTab('dividends') },
      ];

  const hasActivePendingApp = useMemo(
    () => Boolean(initialAppId) || data.applications.some((a) => !a.allotment),
    [data.applications, initialAppId],
  );
  const memberHref = (memberId: string) =>
    `${NIDHI_CUSTOMER_MEMBERS_PATH}?branch=${encodeURIComponent(activeBranchId)}&view=profile&memberId=${encodeURIComponent(memberId)}`;

  const appColumns: DataColumn<SharesData['applications'][number]>[] = [
    {
      key: 'memberNumber',
      label: copy.memberNumber,
      sortValue: (a) => a.memberNumber,
      render: (a) => (
        <Link href={memberHref(a.memberProfileId)} className="nidhi-cell-link">
          {a.memberNumber}
        </Link>
      ),
    },
    {
      key: 'memberName',
      label: copy.fullNameLabel,
      sortValue: (a) => a.memberName,
      render: (a) => (
        <Link href={memberHref(a.memberProfileId)} className="nidhi-cell-link nidhi-cell-link--primary">
          {a.memberName}
        </Link>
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
    {
      key: 'actions',
      label: copy.customerActionsLabel,
      render: (app: SharesData['applications'][number]) => {
        if (reviewerRole === 'checker' && !app.funded) {
          return (
            <div className="workspace-row-actions">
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
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setLifecycleModalAppId(app.id)}>
                {copy.uiManageLifecycle}
              </button>
            </div>
          );
        }
        if (reviewerRole === 'checker' && !app.allotment) {
          return (
            <div className="workspace-row-actions">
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
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setLifecycleModalAppId(app.id)}>
                {copy.uiManageLifecycle}
              </button>
            </div>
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
                href={`${NIDHI_CUSTOMER_SHARES_API_PATH}?certificateId=${encodeURIComponent(app.certificate.id)}&download=1&branch=${encodeURIComponent(activeBranchId)}`}
              >
                {copy.memberOnboarding.download}
              </a>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setLifecycleModalAppId(app.id)}
              >
                {copy.uiViewLifecycle}
              </button>
            </div>
          );
        }
        if (reviewerRole === 'checker' && app.allotment) {
          return (
            <div className="workspace-row-actions">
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
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setLifecycleModalAppId(app.id)}>
                {copy.uiManageLifecycle}
              </button>
            </div>
          );
        }
        return (
          <div className="workspace-row-actions">
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setLifecycleModalAppId(app.id)}>
              {app.allotment ? copy.uiViewLifecycle : copy.uiManageLifecycle}
            </button>
          </div>
        );
      },
    },
  ];

  const certColumns: DataColumn<SharesData['certificates'][number]>[] = [
    {
      key: 'memberNumber',
      label: copy.memberNumber,
      sortValue: (c) => c.memberNumber ?? '',
      render: (c) => c.memberProfileId && c.memberNumber
        ? <Link href={memberHref(c.memberProfileId)} className="nidhi-cell-link">{c.memberNumber}</Link>
        : (c.memberNumber ?? '—'),
    },
    {
      key: 'memberName',
      label: copy.fullNameLabel,
      sortValue: (c) => c.memberName ?? '',
      render: (c) => c.memberProfileId && c.memberName
        ? <Link href={memberHref(c.memberProfileId)} className="nidhi-cell-link nidhi-cell-link--primary">{c.memberName}</Link>
        : (c.memberName ?? '—'),
    },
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
            href={`${NIDHI_CUSTOMER_SHARES_API_PATH}?certificateId=${encodeURIComponent(c.id)}&download=1&branch=${encodeURIComponent(activeBranchId)}`}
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
          {hasActivePendingApp && (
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
          )}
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
        <section aria-labelledby="customer-share-transfer-title">
          <h2 id="customer-share-transfer-title" className="sr-only">{copy.customerShareTransferTitle}</h2>
          <DataTable
            copy={copy}
            rows={data.transfers}
            columns={transferColumns}
            rowKey={(t) => t.id}
            caption={copy.customerShareTransferTitle}
            emptyTitle={copy.noShareLifecycle}
            toolbar={reviewerRole ? (
              <div className="workspace-row-actions">
                <ActionButton
                  type="button"
                  variant="primary-pill"
                  size="sm"
                  icon="swap_horiz"
                  disabled={!ready}
                  onClick={() => setTransferModalOpen(true)}
                >
                  {reviewerRole === 'checker' ? copy.customerExecuteTransferBtn : copy.uiNewShareTransfer}
                </ActionButton>
              </div>
            ) : undefined}
          />
        </section>
      )}

      {activeTab === 'dividends' && (
        <section aria-labelledby="customer-dividend-list-title">
          <h2 id="customer-dividend-list-title" className="sr-only">{copy.dividendPayments}</h2>
          <DataTable
            copy={copy}
            rows={data.dividends}
            columns={dividendColumns}
            rowKey={(d) => d.id}
            caption={copy.dividendPayments}
            emptyTitle={copy.dividendNoEntitlements}
            toolbar={reviewerRole ? (
              <div className="workspace-row-actions">
                <ActionButton
                  type="button"
                  variant="primary-pill"
                  size="sm"
                  icon="payments"
                  disabled={!ready}
                  onClick={() => setDeclareDivModalOpen(true)}
                >
                  {copy.customerDeclareDividendBtn}
                </ActionButton>
                {reviewerRole === 'maker' && data.dividends.length > 0 && (
                  <ActionButton
                    type="button"
                    variant="outline-pill"
                    size="sm"
                    icon="playlist_add_check"
                    disabled={!ready}
                    onClick={() => setBatchDivModalOpen(true)}
                  >
                    {copy.customerPrepareDividendBatchBtn}
                  </ActionButton>
                )}
              </div>
            ) : undefined}
          />
        </section>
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
          <PanelCard
            id="customer-share-terms-title"
            variant="elevated"
            size="lg"
            icon="policy"
            iconTone="primary"
            title={copy.customerShareTermsTitle}
            subtitle={copy.memberOnboarding.shareTermsAlreadyApprovedNote}
            headerAction={(
                <div className="workspace-row-actions">
                  {data.shareTerms?.isSyntheticTraining && (
                    <StatusBadge status="PENDING" label={copy.memberOnboarding.syntheticPolicyBadge} />
                  )}
                  {data.shareTerms && (
                    <StatusBadge
                      status="APPROVED"
                      label={`${copy.policyApproved} · ${copy.memberOnboarding.shareTermsRevisionLabel} ${data.shareTerms.revisionNumber ?? 1}`}
                    />
                  )}
                  {reviewerRole === 'maker' && data.activePolicyVersionId && !data.hasPendingShareTerms && (
                    <ActionButton
                      type="button"
                      variant="primary-pill"
                      size="sm"
                      icon="edit"
                      disabled={busy || !ready}
                      onClick={() => {
                        setTermsSeedRev(null);
                        setTermsModalOpen(true);
                      }}
                    >
                      {data.activePolicyHasShareTerms ? copy.memberOnboarding.shareTermsProposeRevision : copy.customerProposeShareTermsBtn}
                    </ActionButton>
                  )}
                </div>
              )}
            >
              {data.shareTerms && (
                <dl className="nidhi-kpi-grid-4">
                  <div className="nidhi-kpi-tile"><dt>{copy.customerShareNominalValue}</dt><dd>{inr(data.shareTerms.nominalValue)}</dd></div>
                  <div className="nidhi-kpi-tile"><dt>{copy.customerMinAgeLabel}</dt><dd>{data.shareTerms.minimumAge}</dd></div>
                  <div className="nidhi-kpi-tile"><dt>{copy.memberOnboarding.admissionShares}</dt><dd>{data.shareTerms.minimumAdmissionShares ?? 0}</dd></div>
                  <div className="nidhi-kpi-tile"><dt>{copy.customerMinFdShares}</dt><dd>{data.shareTerms.minimumFdShares}</dd></div>
                  <div className="nidhi-kpi-tile"><dt>{copy.customerMinRdShares}</dt><dd>{data.shareTerms.minimumRdShares}</dd></div>
                  <div className="nidhi-kpi-tile"><dt>{copy.memberOnboarding.minimumSavingsSharesLabel}</dt><dd>{data.shareTerms.minimumSavingsShares ?? 1}</dd></div>
                  <div className="nidhi-kpi-tile"><dt>{copy.memberOnboarding.sharePaymentConditionLabel}</dt><dd>{paymentConditionLabel(copy, data.shareTerms.sharePaymentCondition)}</dd></div>
                  <div className="nidhi-kpi-tile">
                    <dt>{copy.versionLabel}</dt>
                    <dd>{data.shareTerms.policyVersionCode ?? '—'}{data.shareTerms.approvedAt ? ` · ${data.shareTerms.approvedAt}` : ''}</dd>
                  </div>
                </dl>
              )}

              {(data.statutoryComparison?.length ?? 0) > 0 && (
                <div className="workspace-subtable">
                  <h3 className="nidhi-section-subtitle">{copy.memberOnboarding.statutoryVsCompanyTitle}</h3>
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

              {reviewerRole === 'checker' && data.pendingShareTerms.length > 0 && (
                <div className="workspace-subtable workspace-stack">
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
                  <div className="nidhi-table-scroll">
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
                </div>
              )}
            </PanelCard>

          {reviewerRole === 'maker' && data.pendingShareTerms.length > 0 && (
            <PanelCard
              id="customer-share-terms-submit-title"
              variant="elevated"
              size="md"
              icon="send"
              iconTone="info"
              title={copy.wp28SubmitForReviewBtn}
            >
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
              </PanelCard>
          )}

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
              <PanelCard
                id="customer-share-terms-compare-title"
                variant="elevated"
                size="md"
                icon="compare_arrows"
                iconTone="neutral"
                title={copy.memberOnboarding.shareTermsCompareTitle}
              >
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
                </PanelCard>
            );
          })()}

          {historyList.length > 0 && (
            <PanelCard
              id="customer-share-terms-history-title"
              variant="elevated"
              size="md"
              icon="history"
              iconTone="neutral"
              title={copy.memberOnboarding.shareTermsHistoryTitle}
            >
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
                        {reviewerRole === 'maker' && <th>{copy.customerActionsLabel}</th>}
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
                          {reviewerRole === 'maker' && (
                            <td>
                              {data.activePolicyVersionId && !data.hasPendingShareTerms && (
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  disabled={busy || !ready}
                                  onClick={() => {
                                    setTermsSeedRev(rev);
                                    setTermsModalOpen(true);
                                  }}
                                >
                                  {copy.uiRevise}
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </PanelCard>
          )}
        </div>
      )}

      <ModalDialog
        open={Boolean(lifecycleModalAppId)}
        onClose={() => setLifecycleModalAppId(null)}
        title={copy.memberOnboarding.shareLifecycleTitle}
        icon="assignment"
        size="lg"
        closeLabel={copy.uiClose}
      >
        {lifecycleModalAppId && (
          <ShareTransactionWorkspace
            inModal
            copy={copy}
            language={language}
            activeBranchId={activeBranchId}
            businessDate={businessDate}
            reviewerRole={reviewerRole}
            applications={data.applications}
            selectedAppId={lifecycleModalAppId}
            onSelectAppId={(id) => {
              setSelectedAppId(id);
              setLifecycleModalAppId(id);
            }}
            bankAccounts={data.bankAccounts ?? []}
            busy={busy}
            ready={ready}
            sendShareCommand={sendShareCommand}
            onViewCertificate={(id, autoPrint) => void openCertificatePreview(id, Boolean(autoPrint))}
          />
        )}
      </ModalDialog>

      <ModalDialog
        open={transferModalOpen}
        onClose={() => setTransferModalOpen(false)}
        title={copy.customerShareTransferTitle}
        icon="swap_horiz"
        size="lg"
        closeLabel={copy.uiClose}
      >
        {reviewerRole === 'checker' ? (
          <form
            className="workspace-form-grid"
            onSubmit={(e) =>
              void submitFormCommand(
                e,
                (fd) => ({
                  command: 'executeShareTransfer',
                  fromMemberId: String(fd.get('fromMemberId') ?? ''),
                  toMemberId: String(fd.get('toMemberId') ?? ''),
                  shares: Number(fd.get('shares') ?? 1),
                  reason: String(fd.get('reason') ?? '').trim(),
                }),
                () => setTransferModalOpen(false),
              )
            }
          >
            <label className="workspace-field">
              <span>{copy.customerFromMemberLabel}</span>
              <select name="fromMemberId" className="form-control" required defaultValue="">
                <option value="" disabled>{copy.customerSelectMemberLabel}</option>
                {data.approvedMembers.map((m) => <option key={m.id} value={m.id}>{m.memberNumber} · {m.name}</option>)}
              </select>
            </label>
            <label className="workspace-field">
              <span>{copy.customerToMemberLabel}</span>
              <select name="toMemberId" className="form-control" required defaultValue="">
                <option value="" disabled>{copy.customerSelectMemberLabel}</option>
                {data.approvedMembers.map((m) => <option key={m.id} value={m.id}>{m.memberNumber} · {m.name}</option>)}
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
              <button type="button" className="btn btn-secondary" onClick={() => setTransferModalOpen(false)}>{copy.uiCancel}</button>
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
                  {data.approvedMembers.map((m) => <option key={m.id} value={m.id}>{m.memberNumber} · {m.name}</option>)}
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.customerToMemberLabel}</span>
                <select name="xferTo" className="form-control" value={transferToId} onChange={(e) => setTransferToId(e.target.value)}>
                  {data.approvedMembers.map((m) => <option key={m.id} value={m.id}>{m.memberNumber} · {m.name}</option>)}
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
                onRecorded={() => {
                  setTransferModalOpen(false);
                  router.refresh();
                }}
              />
            )}
          </div>
        )}
      </ModalDialog>

      <ModalDialog
        open={declareDivModalOpen}
        onClose={() => setDeclareDivModalOpen(false)}
        title={copy.customerDeclareDividendBtn}
        icon="payments"
        size="lg"
        closeLabel={copy.uiClose}
      >
        {reviewerRole === 'checker' ? (
          <form
            className="nidhi-modal-grid-3"
            onSubmit={(e) =>
              void submitFormCommand(
                e,
                (fd) => ({
                  command: 'declareDividend',
                  fyCode: String(fd.get('fyCode') ?? '').trim(),
                  resolutionRef: String(fd.get('resolutionRef') ?? '').trim(),
                  recordDate: String(fd.get('recordDate') ?? businessDate),
                  businessDate: String(fd.get('businessDate') ?? businessDate),
                  distributableProfit: String(fd.get('distributableProfit') ?? '').trim(),
                  dividendRatePct: String(fd.get('dividendRatePct') ?? '').trim(),
                  statutoryCapPct: String(fd.get('statutoryCapPct') ?? '').trim(),
                  faceValue: String(fd.get('faceValue') ?? '').trim(),
                }),
                () => setDeclareDivModalOpen(false),
              )
            }
          >
            <label className="workspace-field"><span>{copy.customerFyCodeLabel}</span><input name="fyCode" className="form-control" required /></label>
            <label className="workspace-field"><span>{copy.opsRequestRef}</span><input name="resolutionRef" className="form-control" required /></label>
            <label className="workspace-field"><span>{copy.opsValueDate}</span><input name="recordDate" type="date" className="form-control" defaultValue={businessDate} required /></label>
            <label className="workspace-field"><span>{copy.opsValueDate}</span><input name="businessDate" type="date" className="form-control" defaultValue={businessDate} required /></label>
            <label className="workspace-field"><span>{copy.customerDistributableProfitLabel}</span><input name="distributableProfit" className="form-control" required /></label>
            <label className="workspace-field"><span>{copy.customerDividendRatePctLabel}</span><input name="dividendRatePct" className="form-control" required /></label>
            <label className="workspace-field"><span>{copy.customerStatutoryCapPctLabel}</span><input name="statutoryCapPct" className="form-control" required /></label>
            <label className="workspace-field"><span>{copy.customerShareNominalValue}</span><input name="faceValue" className="form-control" defaultValue={data.shareTerms?.nominalValue ?? ''} required /></label>
            <div className="workspace-form-actions nidhi-span-all">
              <button type="button" className="btn btn-secondary" onClick={() => setDeclareDivModalOpen(false)}>{copy.uiCancel}</button>
              <button type="submit" className="btn btn-primary" disabled={busy || !ready}>{copy.customerDeclareDividendBtn}</button>
            </div>
          </form>
        ) : (
          <div className="workspace-stack">
            <div className="nidhi-modal-grid-3">
              <label className="workspace-field"><span>{copy.customerFyCodeLabel}</span><input name="divFyCode" className="form-control" value={divFyCode} onChange={(e) => setDivFyCode(e.target.value)} /></label>
              <label className="workspace-field"><span>{copy.opsRequestRef}</span><input name="divResolutionRef" className="form-control" value={divResolutionRef} onChange={(e) => setDivResolutionRef(e.target.value)} /></label>
              <label className="workspace-field"><span>{copy.opsValueDate}</span><input name="divRecordDate" type="date" className="form-control" value={divRecordDate} onChange={(e) => setDivRecordDate(e.target.value)} /></label>
              <label className="workspace-field"><span>{copy.customerDistributableProfitLabel}</span><input name="divProfit" className="form-control" value={divProfit} onChange={(e) => setDivProfit(e.target.value)} /></label>
              <label className="workspace-field"><span>{copy.customerDividendRatePctLabel}</span><input name="divRatePct" className="form-control" value={divRatePct} onChange={(e) => setDivRatePct(e.target.value)} /></label>
              <label className="workspace-field"><span>{copy.customerStatutoryCapPctLabel}</span><input name="divCapPct" className="form-control" value={divCapPct} onChange={(e) => setDivCapPct(e.target.value)} /></label>
              <label className="workspace-field"><span>{copy.customerShareNominalValue}</span><input name="divFaceValue" className="form-control" value={divFaceValue} onChange={(e) => setDivFaceValue(e.target.value)} /></label>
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
                onRecorded={() => {
                  setDeclareDivModalOpen(false);
                  router.refresh();
                }}
              />
            )}
          </div>
        )}
      </ModalDialog>

      <ModalDialog
        open={batchDivModalOpen}
        onClose={() => setBatchDivModalOpen(false)}
        title={copy.customerPrepareDividendBatchBtn}
        icon="playlist_add_check"
        size="md"
        closeLabel={copy.uiClose}
      >
        <form
          className="workspace-form-grid"
          onSubmit={(e) =>
            void submitFormCommand(
              e,
              (fd, form) => ({
                command: 'prepareDividendBatch',
                declarationId: String(fd.get('declarationId') ?? ''),
                memberProfileId: String(fd.get('memberProfileId') ?? ''),
                batchKey: formRequestKey(form),
                businessDate: String(fd.get('businessDate') ?? businessDate),
                taxAmount: String(fd.get('taxAmount') ?? '').trim(),
              }),
              () => setBatchDivModalOpen(false),
            )
          }
        >
          <label className="workspace-field">
            <span>{copy.dividendEntitlement}</span>
            <select name="declarationId" className="form-control" required defaultValue={data.dividends[0]?.id ?? ''}>
              {data.dividends.map((div) => (
                <option key={div.id} value={div.id}>{div.fyCode} · {div.resolutionRef}</option>
              ))}
            </select>
          </label>
          <label className="workspace-field">
            <span>{copy.memberNumber}</span>
            <select name="memberProfileId" className="form-control" required defaultValue={data.approvedMembers[0]?.id ?? ''}>
              {data.approvedMembers.map((m) => (
                <option key={m.id} value={m.id}>{m.memberNumber} · {m.name}</option>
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
            <button type="button" className="btn btn-secondary" onClick={() => setBatchDivModalOpen(false)}>{copy.uiCancel}</button>
            <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
              {copy.customerPrepareDividendBatchBtn}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={termsModalOpen}
        onClose={() => setTermsModalOpen(false)}
        title={data.activePolicyHasShareTerms ? copy.memberOnboarding.shareTermsProposeRevision : copy.customerProposeShareTermsBtn}
        icon="policy"
        size="lg"
        closeLabel={copy.uiClose}
      >
        {data.activePolicyVersionId && (() => {
          const seed = termsSeedRev ?? latestRevision;
          return (
            <form
              key={seed?.id ?? 'new'}
              className="nidhi-modal-grid-3"
              onSubmit={(e) =>
                void submitFormCommand(
                  e,
                  (fd) => ({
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
                  }),
                  () => setTermsModalOpen(false),
                )
              }
            >
              <input type="hidden" name="policyVersionId" value={data.activePolicyVersionId} />
              <label className="workspace-field">
                <span>{copy.customerShareNominalValue}</span>
                <input name="nominalValue" className="form-control" defaultValue={seed?.nominalValue ?? '10.00'} required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerMinAgeLabel}</span>
                <input name="minimumAge" type="number" min={1} max={120} className="form-control" defaultValue={seed?.minimumAge ?? 18} required />
              </label>
              <label className="workspace-field">
                <span>{copy.memberOnboarding.admissionShares}</span>
                <input name="minimumAdmissionShares" type="number" min={0} max={100000} className="form-control" defaultValue={seed?.minimumAdmissionShares ?? 0} required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerMinFdShares}</span>
                <input name="minimumFdShares" type="number" min={1} className="form-control" defaultValue={seed?.minimumFdShares ?? 10} required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerMinRdShares}</span>
                <input name="minimumRdShares" type="number" min={1} className="form-control" defaultValue={seed?.minimumRdShares ?? 1} required />
              </label>
              <label className="workspace-field">
                <span>{copy.memberOnboarding.minimumSavingsSharesLabel}</span>
                <input name="minimumSavingsShares" type="number" min={1} className="form-control" defaultValue={seed?.minimumSavingsShares ?? 1} required />
              </label>
              <label className="workspace-field nidhi-span-2">
                <span>{copy.memberOnboarding.sharePaymentConditionLabel}</span>
                <select name="sharePaymentCondition" className="form-control" defaultValue={seed?.sharePaymentCondition ?? 'NONE_AT_ADMISSION'}>
                  {SHARE_PAYMENT_CONDITIONS.map((cond) => (
                    <option key={cond} value={cond}>{paymentConditionLabel(copy, cond)}</option>
                  ))}
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.memberOnboarding.shareTermsEffectiveFrom}</span>
                <input name="effectiveFrom" type="date" className="form-control" defaultValue={seed?.effectiveFrom ?? businessDate} required />
              </label>
              <label className="workspace-field nidhi-span-all">
                <span>{copy.memberOnboarding.shareTermsChangeSummary}</span>
                <input name="changeSummary" className="form-control" maxLength={300} />
              </label>
              <div className="workspace-form-actions nidhi-span-all">
                <button type="button" className="btn btn-secondary" onClick={() => setTermsModalOpen(false)}>{copy.uiCancel}</button>
                <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                  {data.activePolicyHasShareTerms ? copy.memberOnboarding.shareTermsProposeRevision : copy.customerProposeShareTermsBtn}
                </button>
              </div>
            </form>
          );
        })()}
      </ModalDialog>

      <ModalDialog
        open={requestOpen}
        onClose={() => setRequestOpen(false)}
        title={copy.customerRequestSharesTitle}
        icon="pie_chart"
        size="md"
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
      </ModalDialog>

      <ModalDialog
        open={Boolean(certPreview)}
        onClose={() => setCertPreview(null)}
        title={certPreview ? `${copy.customerCertificateLabel} · ${certPreview.serialNumber}` : ''}
        icon="workspace_premium"
        size="lg"
        closeLabel={copy.uiClose}
      >
        {certPreview && (
          <ShareCertificateTemplate
            certificate={certPreview}
            copy={copy}
            branchName={activeBranchName}
            language={language}
            downloadHref={`${NIDHI_CUSTOMER_SHARES_API_PATH}?certificateId=${encodeURIComponent(certPreview.id)}&download=1&branch=${encodeURIComponent(activeBranchId)}`}
          />
        )}
      </ModalDialog>
    </div>
  );
}
