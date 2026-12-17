'use client';

import { useMemo, useState, useSyncExternalStore, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  DataTable,
  Drawer,
  FilterBar,
  InlineNotice,
  PageHeader,
  SectionTabs,
  StatusBadge,
  type DataColumn,
} from '@/components/nidhi/ui';
import type { en } from '@/i18n/en';
import CustomerRecoveryReportsPanel from '@/components/nidhi/CustomerRecoveryReportsPanel';
import CustomerGovernanceOpsPanel, { type GovernanceOpsData } from '@/components/nidhi/CustomerGovernanceOpsPanel';
import CompanyApplicabilityPanel, { type ApplicabilityProfileItem } from '@/components/nidhi/regulatory/CompanyApplicabilityPanel';
import HistoricalProvenanceBanner, { type ProvenanceAnnotationItem } from '@/components/nidhi/regulatory/HistoricalProvenanceBanner';
import PolicyComparisonPanel from '@/components/nidhi/regulatory/PolicyComparisonPanel';
import RegulatoryLibraryPanel, {
  type RegulatorySourceArtifactItem,
  type SourceCompletenessSummary,
} from '@/components/nidhi/regulatory/RegulatoryLibraryPanel';
import TransactionComplianceDrawer from '@/components/nidhi/regulatory/TransactionComplianceDrawer';
import EvidenceUploader, { type UploadedWorkflowArtifact } from '@/components/nidhi/workflow/EvidenceUploader';
import { buildVerifiedSourceRegister, type OfficialRegulatorySourceSpec } from '@/lib/nidhi/regulatorySourceCatalogue';
import type { WP29ClauseResult } from '@/lib/nidhi/regulatory/clauseEvaluators';
import type {
  ClassificationHistoryRecord,
  ProvisionBatchRecord,
  RecoveryFollowUpCase,
  TrackedExportJob,
} from '@/lib/nidhi/recoveryLifecycle';
import {
  NIDHI_CUSTOMER_ACCOUNTING_PATH,
  NIDHI_CUSTOMER_APPROVALS_PATH,
  NIDHI_CUSTOMER_COLLECTIONS_PATH,
  NIDHI_CUSTOMER_COMPANY_SETUP_PATH,
  NIDHI_CUSTOMER_COMPLIANCE_PATH,
  NIDHI_CUSTOMER_DEPOSITS_PATH,
  NIDHI_CUSTOMER_GOVERNANCE_API_PATH,
  NIDHI_CUSTOMER_LENDING_PATH,
  NIDHI_CUSTOMER_MEMBERS_PATH,
  NIDHI_CUSTOMER_SHARES_PATH,
} from '@/lib/nidhi/edition';

const subscribeToHydration = () => () => {};
const ALL_RULE_IDS = ['N01', 'N02', 'N03', 'N04', 'N05', 'N06', 'N07', 'N08', 'N09', 'N10', 'N11', 'N12', 'N13'] as const;

type PolicyVersionRow = {
  id: string;
  versionCode: string;
  legalEntityRef: string;
  legalRegime: string;
  evidenceHash: string;
  signedEvidenceHash: string | null;
  appliesFrom: string;
  appliesUntil: string;
  createdAt: string;
  status: 'PENDING' | 'APPROVED' | 'EXPIRED' | 'REJECTED';
  approved: boolean;
  expired: boolean;
  rejected: boolean;
  approvedAt: string | null;
  makerId: string;
  maker: string | null;
  makerBranchId: string;
  checkerId: string | null;
  checker: string | null;
  checkerBranchId: string | null;
  rejection: { checker: string | null; reason: string; rejectedAt: string } | null;
  canApprove: boolean;
  canReject: boolean;
  sourceRegister: { ruleId: string; url: string; section: string }[];
  configuredParameters: {
    lendingTerms: {
      id: string;
      collateralClass: string;
      maxLtvPct: string;
      maxTenureMonths: number;
      maxRateSpreadPct: string;
      memberExposureCap: string;
      maxValuationAgeDays: number;
      maxRescheduleShiftDays: number | null;
      requireFirstNamedJointHolder: boolean;
      approved: boolean;
    }[];
    depositLimits: {
      minimumFdMonths: number;
      minimumRdMonths: number;
      maximumMonths: number;
      maximumRate: string;
      maximumDepositLiability: string;
      approved: boolean;
    } | null;
    shareTerms: {
      nominalValue: string;
      minimumFdShares: number;
      minimumRdShares: number;
      minimumAge: number;
      approved: boolean;
    } | null;
  };
  availableDocuments: { kind: 'SOURCE' | 'TEMPLATE' | 'ENCRYPTED_EVIDENCE'; label: string; ref: string; hash?: string }[];
  approvalHistory: {
    event: 'PROPOSED' | 'APPROVED' | 'REJECTED';
    actor: string | null;
    at: string;
    branchId: string | null;
    note: string | null;
    historicalNote?: boolean;
  }[];
};

type PolicyDecisionRow = {
  id: string;
  decisionRef: string;
  command: string;
  subjectRef: string;
  subjectLabel: string;
  subjectModule: string | null;
  status: string;
  reason: string | null;
  factsRef: string | null;
  policyVersionId: string | null;
  policyVersionCode: string | null;
  legalEntityRef: string | null;
  legalRegime: string | null;
  ruleOutcomes: Record<string, 'PASS' | 'FAIL' | 'UNRESOLVED'>;
  evaluatedRules: string[];
  maker: string | null;
  checker: string | null;
  verifiedEvidence: {
    id: string;
    evidenceRef: string;
    evidenceHash: string;
    reason: string;
    verifiedBy: string | null;
    verifiedAt: string | null;
    expiresAt: string | null;
  } | null;
  expiresAt: string | null;
  isExpired: boolean;
  consumed: boolean;
  financialEvent: {
    id: string;
    kind: string;
    sourceRef: string;
    sequence: number;
    businessDate: string;
  } | null;
  evaluatedAt: string;
  evaluationSnapshotId?: string | null;
  overallDisposition?: string;
  clauseResults?: WP29ClauseResult[];
  factsDigest?: string | null;
  isHistoricalLegacy?: boolean;
  provenanceAnnotations?: Array<{
    id: string;
    defectCategory: string;
    originalReference: string;
    correctedReference: string | null;
    correctedLabel: string | null;
    approvalRef: string | null;
    annotatedAt: string;
  }>;
};

type ComplianceData = {
  policyVersions: PolicyVersionRow[];
  policyDecisions: PolicyDecisionRow[];
  statutoryInputs: {
    id: string;
    asOfDate: string;
    sourceDocumentRef: string;
    evidenceHash: string | null;
    effectiveFrom: string;
    effectiveTo: string;
    paidUpEquityShareCapital: string;
    netOwnedFunds: string;
    eligibleUnencumberedReserve: string;
    approvedReserveReferenceDate: string;
    npaGrossAmount: string;
    npaProvisionHeld: string;
    caReviewerId: string;
    csReviewerId: string | null;
    makerName?: string | null;
    makerUnknown?: boolean;
    checkerName?: string | null;
    checkerUnknown?: boolean;
    approved: boolean;
  }[];
  snapshot: {
    asOfDate: string;
    policyVersionCode: string;
    expectedRule14ReferenceDate: string;
    overallStatus: 'COMPLIANT' | 'REVIEW_REQUIRED';
    reviewReasons: string[];
    metrics: {
      memberCount: number;
      paidUpEquityShareCapital: string;
      netOwnedFunds: string;
      depositCap: string;
      currentDepositsOutstanding: string;
      requiredRule14Reserve: string;
      eligibleUnencumberedReserve: string;
      reserveShortfall: string;
      npaGrossAmount: string;
      npaProvisionHeld: string;
    };
  } | null;
  reportCatalogue: {
    code: string;
    category: string;
    basis: string;
    scope: string;
    requiresCaCsSignoff: boolean;
    canDownload: boolean;
    currentOnly: boolean;
  }[];
  policyEvidence: {
    id: string;
    maker: string | null;
    evidenceRef: string;
    evidenceHash: string;
    reason: string;
    ruleOutcomes: Record<string, 'PASS' | 'FAIL' | 'UNRESOLVED'>;
    expiresAt: string;
    targetKind: string;
    status: 'VERIFIED' | 'REJECTED' | 'PENDING';
    canVerify: boolean;
  }[];
  recoveryAndExports: {
    classifications: ClassificationHistoryRecord[];
    provisionBatches: ProvisionBatchRecord[];
    followUps: RecoveryFollowUpCase[];
    trackedExports: TrackedExportJob[];
  };
  governanceOps?: GovernanceOpsData;
  wp29?: {
    sourceCompleteness: SourceCompletenessSummary;
    sourceInventory: readonly OfficialRegulatorySourceSpec[];
    sourceArtifacts: RegulatorySourceArtifactItem[];
    applicabilityProfiles: ApplicabilityProfileItem[];
    provenanceAnnotations: ProvenanceAnnotationItem[];
    evaluationSnapshots: Array<{
      id: string;
      command: string;
      stage: string;
      subjectRef: string;
      policyDecisionId: string | null;
      workflowRequestId: string | null;
      overallDisposition: string;
      factsDigest: string;
      evaluatedAt: string;
      isHistoricalLegacy: boolean;
    }>;
  };
};

export default function CustomerComplianceClient({
  copy,
  language,
  themeKey,
  companyName,
  activeBranchName,
  activeBranchId,
  businessDate,
  reviewerRole,
  canReadEntityReport,
  asOf,
  reportUrl,
  data,
}: {
  copy: typeof en.nidhi;
  language: string;
  themeKey: string;
  companyName: string;
  activeBranchName: string;
  activeBranchId: string;
  businessDate: string;
  reviewerRole: 'maker' | 'checker' | null;
  canReadEntityReport: boolean;
  asOf: string | null;
  reportUrl: string | null;
  data: ComplianceData;
}) {
  const router = useRouter();
  const ready = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const searchParams = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const returnTo = searchParams.get('returnTo');
  const validTabs = new Set([
    'overview', 'regulatoryLibrary', 'applicability', 'policyCompare', 'policies', 'evidence', 'statutory', 'provenance', 'reports', 'governanceOps',
  ]);
  const initialTab = (requestedTab && validTabs.has(requestedTab) ? requestedTab : 'overview') as
    'overview' | 'regulatoryLibrary' | 'applicability' | 'policyCompare' | 'policies' | 'evidence' | 'statutory' | 'provenance' | 'reports' | 'governanceOps';
  const [activeTab, setActiveTab] = useState<
    'overview' | 'regulatoryLibrary' | 'applicability' | 'policyCompare' | 'policies' | 'evidence' | 'statutory' | 'provenance' | 'reports' | 'governanceOps'
  >(initialTab);
  const [inspectDecisionId, setInspectDecisionId] = useState<string | null>(null);
  const [inspectSnapshotId, setInspectSnapshotId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reportAsOf, setReportAsOf] = useState(businessDate);
  const [notice, setNotice] = useState<{
    error: boolean;
    message: string;
    issues?: { field: string; message: string; howToFix: string }[];
  }>();

  // Policy versions search & filter
  const [policySearch, setPolicySearch] = useState('');
  const [policyStatusFilter, setPolicyStatusFilter] = useState('ALL');
  const [selectedPolicyId, setSelectedPolicyId] = useState<string | null>(null);
  const [checkerReviewConfirmed, setCheckerReviewConfirmed] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [policyRegime, setPolicyRegime] = useState('NIDHI_RULES_2014');
  const [policyArtifacts, setPolicyArtifacts] = useState<UploadedWorkflowArtifact[]>([]);
  const [statutoryArtifacts, setStatutoryArtifacts] = useState<UploadedWorkflowArtifact[]>([]);

  const reviewedSources = useMemo(
    () => buildVerifiedSourceRegister(policyRegime === 'NIDHI_RULES_2014_AMENDED_2022' ? 'Nidhi (Amendment) Rules 2022' : 'Nidhi Rules 2014'),
    [policyRegime],
  );

  // Policy decisions search & filter
  const [decisionSearch, setDecisionSearch] = useState('');
  const [decisionStatusFilter, setDecisionStatusFilter] = useState('ALL');
  const [decisionCommandFilter, setDecisionCommandFilter] = useState('ALL');
  const [decisionConsumedFilter, setDecisionConsumedFilter] = useState('ALL');
  const [selectedDecisionId, setSelectedDecisionId] = useState<string | null>(null);

  const numbers = new Intl.NumberFormat(language);

  function workspaceHref(basePath: string) {
    const params = new URLSearchParams({ branch: activeBranchId, lang: language, theme: themeKey });
    return `${basePath}?${params.toString()}`;
  }

  function moduleHref(mod: string | null) {
    switch (mod) {
      case 'members': return workspaceHref(NIDHI_CUSTOMER_MEMBERS_PATH);
      case 'shares': return workspaceHref(NIDHI_CUSTOMER_SHARES_PATH);
      case 'deposits': return workspaceHref(NIDHI_CUSTOMER_DEPOSITS_PATH);
      case 'lending': return workspaceHref(NIDHI_CUSTOMER_LENDING_PATH);
      case 'collections': return workspaceHref(NIDHI_CUSTOMER_COLLECTIONS_PATH);
      case 'accounting': return workspaceHref(NIDHI_CUSTOMER_ACCOUNTING_PATH);
      default: return null;
    }
  }

  const selectedPolicy = useMemo(
    () => data.policyVersions.find((p) => p.id === selectedPolicyId) ?? null,
    [data.policyVersions, selectedPolicyId],
  );

  const selectedDecision = useMemo(
    () => data.policyDecisions.find((d) => d.id === selectedDecisionId) ?? null,
    [data.policyDecisions, selectedDecisionId],
  );

  const filteredPolicies = useMemo(() => {
    const q = policySearch.trim().toLowerCase();
    return data.policyVersions.filter((pv) => {
      if (policyStatusFilter !== 'ALL' && pv.status !== policyStatusFilter) return false;
      if (!q) return true;
      return [pv.versionCode, pv.legalEntityRef, pv.legalRegime, pv.maker ?? '', pv.checker ?? '']
        .some((val) => val.toLowerCase().includes(q));
    });
  }, [data.policyVersions, policySearch, policyStatusFilter]);

  const commandLabels = useMemo<Record<string, string>>(() => ({
    admitMember: copy.wp28OpAdmitMember, verifyNominees: copy.wp28OpVerifyNominees,
    approveShareTerms: copy.wp28OpApproveShareTerms, approveDepositLimits: copy.wp28OpApproveDepositLimits,
    publishDepositProduct: copy.wp28OpPublishDepositProduct, allotShares: copy.wp28OpShareAllotment,
    transferShares: copy.wp28OpTransferShares, exitMembership: copy.wp28OpExitMembership,
    openDeposit: copy.wp28OpOpenDeposit, acceptDeposit: copy.customerContributionsTitle,
    collectFieldDeposit: copy.customerNavCollections, collectMixedReceipt: copy.customerReceiptsTitle,
    renewDeposit: copy.customerRenewDepositBtn, sanctionSecuredLoan: copy.wp28OpSanctionLoan,
    fundSecuredLoan: copy.wp28OpFundLoanLedger, repayLoan: copy.wp28OpCollectionLoanRepayment,
    closeDeposit: copy.wp28OpApproveSettlement, payInterest: copy.wp28InterestPayment,
    payDividend: copy.wp28DividendPayment, recoverLoan: copy.wp28OpSettleLoan,
    transferBranchCash: copy.customerCashMovementsTitle, correctFinancialEvent: copy.wp28EventCorrection,
    activateImport: copy.wp28ActivateImport,
  }), [copy]);
  const commandLabel = (command: string) => commandLabels[command] ?? copy.wp28OpGeneric;

  const decisionCommands = useMemo(
    () => Array.from(new Set(data.policyDecisions.map((d) => d.command))).sort(),
    [data.policyDecisions],
  );

  const filteredDecisions = useMemo(() => {
    const q = decisionSearch.trim().toLowerCase();
    return data.policyDecisions.filter((dec) => {
      if (decisionStatusFilter !== 'ALL' && dec.status !== decisionStatusFilter) return false;
      if (decisionCommandFilter !== 'ALL' && dec.command !== decisionCommandFilter) return false;
      if (decisionConsumedFilter === 'CONSUMED' && !dec.consumed) return false;
      if (decisionConsumedFilter === 'UNCONSUMED' && dec.consumed) return false;
      if (!q) return true;
      return [commandLabels[dec.command] ?? '', ...(reviewerRole ? [dec.id, dec.decisionRef, dec.command] : []), dec.subjectLabel, dec.subjectRef, dec.reason ?? '', dec.policyVersionCode ?? '']
        .some((val) => val.toLowerCase().includes(q));
    });
  }, [commandLabels, reviewerRole, data.policyDecisions, decisionSearch, decisionStatusFilter, decisionCommandFilter, decisionConsumedFilter]);

  async function sendGovernanceCommand(payload: Record<string, unknown>) {
    setBusy(true);
    setNotice(undefined);
    try {
      const res = await fetch(NIDHI_CUSTOMER_GOVERNANCE_API_PATH, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-branch-id': activeBranchId,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        const issues = Array.isArray(json?.data?.issues)
          ? (json.data.issues as { field: string; message: string; howToFix: string }[])
          : undefined;
        const remediation = typeof json?.data?.remediation === 'string' ? json.data.remediation : '';
        const baseError = json?.error === 'NIDHI_GOVERNANCE_COMMAND_INVALID'
          ? copy.governanceCommandInvalidSummary
          : json?.error === 'NIDHI_STATUTORY_EFFECTIVE_WINDOW_INVALID'
            ? copy.statutoryEffectiveWindowInvalidSummary
            : (json?.error || copy.approvalError);
        const fullMessage = remediation ? `${baseError} — ${remediation}` : baseError;
        setNotice({ error: true, message: fullMessage, issues });
        return;
      }
      setNotice({
        error: false,
        message: payload.command === 'verifyPolicyEvidence' || payload.command === 'rejectPolicyVersion'
          ? copy.customerReviewSaved
          : copy.dividendSaved,
      });
      if (payload.command === 'approvePolicyVersion' || payload.command === 'rejectPolicyVersion') {
        setCheckerReviewConfirmed(false);
        setRejectReason('');
      }
      router.refresh();
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.approvalError });
    } finally {
      setBusy(false);
    }
  }

  async function proposePolicyVersion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    const legalRegime = String(fd.get('legalRegime') ?? 'NIDHI_RULES_2014').trim();
    const artifactId = policyArtifacts[policyArtifacts.length - 1]?.evidenceId;
    await sendGovernanceCommand({
      command: 'proposePolicyVersion',
      versionCode: String(fd.get('versionCode') ?? '').trim(),
      legalEntityRef: String(fd.get('legalEntityRef') ?? '').trim(),
      legalRegime,
      ...(artifactId ? { evidenceArtifactId: artifactId } : {}),
      appliesFrom: String(fd.get('appliesFrom') ?? businessDate),
      appliesUntil: String(fd.get('appliesUntil') ?? businessDate),
      sourceRegister: reviewedSources.map((entry) => ({
        ruleId: entry.ruleId,
        url: entry.url,
        section: entry.section,
      })),
    });
    setPolicyArtifacts([]);
  }

  async function proposeInput(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    const artifactId = statutoryArtifacts[statutoryArtifacts.length - 1]?.evidenceId;
    await sendGovernanceCommand({
      command: 'proposeStatutoryInput',
      asOfDate: String(fd.get('asOfDate') ?? businessDate),
      effectiveFrom: String(fd.get('effectiveFrom') ?? businessDate),
      effectiveTo: String(fd.get('effectiveTo') ?? businessDate),
      paidUpEquityShareCapital: String(fd.get('paidUpEquityShareCapital') ?? ''),
      netOwnedFunds: String(fd.get('netOwnedFunds') ?? ''),
      eligibleUnencumberedReserve: String(fd.get('eligibleUnencumberedReserve') ?? ''),
      approvedReserveReferenceDate: String(fd.get('approvedReserveReferenceDate') ?? businessDate),
      npaGrossAmount: String(fd.get('npaGrossAmount') ?? ''),
      npaProvisionHeld: String(fd.get('npaProvisionHeld') ?? ''),
      ...(artifactId ? { evidenceArtifactId: artifactId } : {}),
      sourceDocumentRef: String(fd.get('sourceDocumentRef') ?? ''),
      caReviewerId: String(fd.get('caReviewerId') ?? ''),
    });
    setStatutoryArtifacts([]);
  }

  function policyStatusBadge(pv: PolicyVersionRow) {
    const label = pv.status === 'APPROVED'
      ? copy.policyApproved
      : pv.status === 'REJECTED'
        ? copy.policyRejectedStatus
        : pv.status === 'EXPIRED'
          ? copy.policyExpiredStatus
          : copy.policyPending;
    return <StatusBadge status={pv.status === 'EXPIRED' ? 'DRAFT' : pv.status} label={label} />;
  }

  function decisionStatusBadge(dec: PolicyDecisionRow) {
    const label = dec.status === 'ALLOW'
      ? copy.policyDecisionAllow
      : dec.status === 'DENY'
        ? copy.policyDecisionDeny
        : dec.status === 'EXPIRED'
          ? copy.policyDecisionExpired
          : copy.policyDecisionReview;
    const statusKey = dec.status === 'EXPIRED' ? 'DRAFT' : dec.status === 'REVIEW_REQUIRED' ? 'PENDING' : dec.status;
    return (
      <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <StatusBadge status={statusKey} label={label} />
        <span className={`badge ${dec.consumed ? 'badge-approved' : 'badge-pending'}`}>
          {dec.consumed ? copy.customerConsumedTag : copy.policyUnconsumedTag}
        </span>
      </span>
    );
  }

  function correctiveActionForReason(code: string) {
    if (['AUTHORITATIVE_FINANCIAL_FACTS_REQUIRED', 'MISSING_SIGNED_CA_INPUTS', 'MISSING_RESERVE_REFERENCE_BALANCE', 'MISSING_APPROVED_WORKING_DAY', 'INVALID_APPROVED_WORKING_DAY', 'MISSING_RESERVE_REFERENCE_DATE', 'STALE_RESERVE_REFERENCE_SNAPSHOT', 'RULE_14_REFERENCE_DATE_MISMATCH', 'BELOW_MINIMUM_PAID_UP_EQUITY', 'BELOW_MINIMUM_NOF'].includes(code)) {
      return { kind: 'tab' as const, tab: 'statutory' as const, label: copy.customerStatutoryInputsTitle };
    }
    if (code === 'POLICY_VERSION_NOT_APPROVED') {
      return { kind: 'tab' as const, tab: 'policies' as const, label: copy.policyReview };
    }
    if (code === 'BELOW_200_MEMBER_THRESHOLD') {
      return { kind: 'link' as const, href: workspaceHref(NIDHI_CUSTOMER_MEMBERS_PATH), label: copy.members };
    }
    if (['DEPOSIT_CAP_EXCEEDED', 'RULE_14_RESERVE_SHORTFALL'].includes(code)) {
      return { kind: 'link' as const, href: workspaceHref(NIDHI_CUSTOMER_DEPOSITS_PATH), label: copy.deposits };
    }
    return null;
  }

  const policyColumns: DataColumn<PolicyVersionRow>[] = [
    {
      key: 'versionCode',
      label: copy.opsPolicyVersion,
      sortValue: (pv) => pv.versionCode,
      render: (pv) => (
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => {
            setCheckerReviewConfirmed(false);
            setRejectReason('');
            setSelectedPolicyId(pv.id);
          }}
        >
          <strong>{pv.versionCode}</strong>
        </button>
      ),
    },
    {
      key: 'legalEntityRef',
      label: copy.customerLegalEntityRefLabel,
      sortValue: (pv) => pv.legalEntityRef,
      render: (pv) => (
        <div>
          <div>{pv.legalEntityRef}</div>
          <div className="workspace-cell-secondary">{pv.legalRegime}</div>
        </div>
      ),
    },
    {
      key: 'effective',
      label: copy.opsValueDate,
      sortValue: (pv) => pv.appliesFrom,
      render: (pv) => `${pv.appliesFrom} – ${pv.appliesUntil}`,
    },
    {
      key: 'maker',
      label: copy.policyProposedByLabel,
      sortValue: (pv) => pv.maker ?? '',
      render: (pv) => pv.maker ?? pv.makerId,
    },
    {
      key: 'status',
      label: copy.statusLabel,
      sortValue: (pv) => pv.status,
      render: (pv) => policyStatusBadge(pv),
    },
    {
      key: 'actions',
      label: copy.customerActionsLabel,
      render: (pv) => (
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => {
            setCheckerReviewConfirmed(false);
            setRejectReason('');
            setSelectedPolicyId(pv.id);
          }}
        >
          {copy.policyInspectBtn}
        </button>
      ),
    },
  ];

  const decisionColumns: DataColumn<PolicyDecisionRow>[] = [
    {
      key: 'command',
      label: copy.customerRequestTypeLabel,
      sortValue: (d) => commandLabel(d.command),
      render: (d) => commandLabel(d.command),
    },
    {
      key: 'subject',
      label: copy.customerSubjectRefLabel,
      sortValue: (d) => d.subjectLabel,
      render: (d) => (
        <div>
          {d.subjectLabel === d.subjectRef ? copy.customerNone : d.subjectLabel}
        </div>
      ),
    },
    {
      key: 'status',
      label: copy.statusLabel,
      sortValue: (d) => d.status,
      render: (d) => decisionStatusBadge(d),
    },
    {
      key: 'policyVersionCode',
      label: copy.opsPolicyVersion,
      sortValue: (d) => d.policyVersionCode ?? '',
      render: (d) => d.policyVersionCode ?? copy.customerNone,
    },
    {
      key: 'evaluatedAt',
      label: copy.opsValueDate,
      sortValue: (d) => d.evaluatedAt,
      render: (d) => d.evaluatedAt.slice(0, 10),
    },
    {
      key: 'actions',
      label: copy.customerActionsLabel,
      render: (d) => (
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setSelectedDecisionId(d.id)}
        >
          {copy.policyInspectBtn}
        </button>
      ),
    },
  ];

  const policyExportUrl = `${NIDHI_CUSTOMER_GOVERNANCE_API_PATH}?${new URLSearchParams({
    report: 'POLICY_VERSIONS_REGISTER',
    asOf: businessDate,
    branchId: activeBranchId,
  })}`;
  const decisionExportUrl = `${NIDHI_CUSTOMER_GOVERNANCE_API_PATH}?${new URLSearchParams({
    report: 'POLICY_DECISIONS_REGISTER',
    asOf: businessDate,
    branchId: activeBranchId,
  })}`;

  return (
    <div className="workspace-stack">
      <PageHeader
        as="h1"
        variant="banner"
        size="md"
        title={copy.customerNavCompliance}
        subtitle={`${companyName} · ${activeBranchName} · ${copy.forecastAsOf}: ${businessDate}`}
        scope={data.snapshot ? (
          <StatusBadge
            status={data.snapshot.overallStatus === 'COMPLIANT' ? 'APPROVED' : 'PENDING'}
            label={data.snapshot.overallStatus === 'COMPLIANT' ? copy.policyCompliantLabel : copy.policyReviewRequiredLabel}
          />
        ) : undefined}
        actions={(
          <div className="nidhi-row-gap-sm">
            {returnTo && returnTo.startsWith('/nidhi/app/') && (
              <Link className="btn btn-secondary btn-sm" href={returnTo}>{copy.backToSetupBtn}</Link>
            )}
            <Link className="btn btn-ghost btn-sm" href={workspaceHref(NIDHI_CUSTOMER_MEMBERS_PATH)}>{copy.customerNavMembers}</Link>
            <Link className="btn btn-ghost btn-sm" href={workspaceHref(NIDHI_CUSTOMER_DEPOSITS_PATH)}>{copy.customerNavDeposits}</Link>
            <Link className="btn btn-ghost btn-sm" href={workspaceHref(NIDHI_CUSTOMER_LENDING_PATH)}>{copy.customerNavLending}</Link>
            <Link className="btn btn-ghost btn-sm" href={workspaceHref(NIDHI_CUSTOMER_COLLECTIONS_PATH)}>{copy.customerNavCollections}</Link>
            <Link className="btn btn-ghost btn-sm" href={workspaceHref(NIDHI_CUSTOMER_APPROVALS_PATH)}>{copy.customerNavApprovals}</Link>
            <Link className="btn btn-ghost btn-sm" href={workspaceHref(NIDHI_CUSTOMER_ACCOUNTING_PATH)}>{copy.customerNavAccounting}</Link>
          </div>
        )}
      />

      {canReadEntityReport && (
        <section className="card workspace-panel" aria-label={copy.complianceSnapshot}>
          <form method="get" action={NIDHI_CUSTOMER_COMPLIANCE_PATH} className="workspace-form-grid">
            <input type="hidden" name="branch" value={activeBranchId} />
            <input type="hidden" name="lang" value={language} />
            <input type="hidden" name="theme" value={themeKey} />
            <label className="workspace-field">
              <span>{copy.forecastAsOf}</span>
              <input type="date" name="asOf" className="form-control" defaultValue={asOf ?? businessDate} max={businessDate} required />
            </label>
            <div className="workspace-form-actions">
              <button className="btn btn-primary" type="submit">{copy.customerLoadComplianceReport}</button>
              {reportUrl && <a className="btn btn-secondary" href={reportUrl}>{copy.customerDownloadComplianceReport}</a>}
            </div>
          </form>
          {!asOf && <p role="alert">{copy.customerInvalidReportDate}</p>}
        </section>
      )}

      {notice && (
        <div className="workspace-stack">
          <InlineNotice tone={notice.error ? 'danger' : 'success'} message={notice.message} />
          {notice.error && notice.issues && notice.issues.length > 0 && (
            <div
              role="alert"
              style={{
                padding: '12px 16px',
                borderRadius: 10,
                border: '1px solid var(--danger)',
                background: 'var(--surface)',
                color: 'var(--text)',
                fontSize: 13,
              }}
            >
              <strong style={{ display: 'block', marginBottom: 6 }}>{copy.howToFixTitle}</strong>
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {notice.issues.map((issue, idx) => (
                  <li key={`${issue.field}-${idx}`}>
                    <code>{issue.field}</code>: {issue.howToFix}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <SectionTabs
        ariaLabel={copy.customerNavCompliance}
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'overview', label: copy.complianceSnapshot, icon: 'gavel' },
          { id: 'regulatoryLibrary', label: copy.wp29TabLibrary, count: data.wp29?.sourceInventory.length, icon: 'menu_book' },
          { id: 'applicability', label: copy.wp29TabApplicability, icon: 'business' },
          { id: 'policyCompare', label: copy.wp29TabCompare, icon: 'compare_arrows' },
          { id: 'policies', label: copy.policyReview, count: data.policyVersions.length, icon: 'policy' },
          { id: 'evidence', label: copy.customerEvidenceQueue, count: data.policyEvidence.length, icon: 'fact_check' },
          { id: 'statutory', label: copy.customerStatutoryInputsTitle, count: data.statutoryInputs.length, icon: 'assignment' },
          { id: 'provenance', label: copy.wp29TabProvenance, count: data.wp29?.provenanceAnnotations.length ?? 0, icon: 'history_edu' },
          { id: 'reports', label: copy.reportCatalogue, count: data.reportCatalogue.length, icon: 'description' },
          { id: 'governanceOps', label: copy.nidhiGovernanceOpsTab, icon: 'admin_panel_settings' },
        ]}
      />

      {activeTab === 'overview' && (
        <div role="tabpanel" id="panel-overview" aria-labelledby="tab-overview">
          <section className="card workspace-panel" aria-labelledby="customer-compliance-snapshot-title">
            <div className="card-header">
              <h2 id="customer-compliance-snapshot-title">{copy.complianceSnapshot}</h2>
              {data.snapshot && (
                <StatusBadge
                  status={data.snapshot.overallStatus === 'COMPLIANT' ? 'APPROVED' : 'PENDING'}
                  label={data.snapshot.overallStatus === 'COMPLIANT' ? copy.policyCompliantLabel : copy.policyReviewRequiredLabel}
                />
              )}
            </div>
            {data.snapshot ? (
              <div className="workspace-stack">
                {(data.snapshot.reviewReasons.includes('MISSING_SIGNED_CA_INPUTS') ||
                  data.snapshot.reviewReasons.includes('AUTHORITATIVE_FINANCIAL_FACTS_REQUIRED')) && (
                  <InlineNotice tone="warning" message={copy.wp28CaCsUnavailableNotice} />
                )}
                <div className="workspace-metrics">
                  <article className="card workspace-metric">
                    <span className="material-icons-outlined" aria-hidden="true">event</span>
                    <div><h3 className="stat-label">{copy.rule14ReferenceDate}</h3><p className="stat-value">{data.snapshot.expectedRule14ReferenceDate}</p></div>
                  </article>
                  <article className="card workspace-metric">
                    <span className="material-icons-outlined" aria-hidden="true">account_balance</span>
                    <div>
                      <h3 className="stat-label">{copy.depositCap}</h3>
                      <p className="stat-value">
                        {data.snapshot.reviewReasons.includes('MISSING_SIGNED_CA_INPUTS')
                          ? copy.wp29NotCalculatedMissingInputs
                          : data.snapshot.metrics.depositCap}
                      </p>
                    </div>
                  </article>
                  <article className="card workspace-metric">
                    <span className="material-icons-outlined" aria-hidden="true">savings</span>
                    <div>
                      <h3 className="stat-label">{copy.requiredReserve}</h3>
                      <p className="stat-value">
                        {data.snapshot.reviewReasons.includes('MISSING_RESERVE_REFERENCE_BALANCE')
                          ? copy.wp29NotCalculatedMissingInputs
                          : data.snapshot.metrics.requiredRule14Reserve}
                      </p>
                    </div>
                  </article>
                  <article className="card workspace-metric">
                    <span className="material-icons-outlined" aria-hidden="true">groups</span>
                    <div><h3 className="stat-label">{copy.members}</h3><p className="stat-value">{numbers.format(data.snapshot.metrics.memberCount)}</p></div>
                  </article>
                </div>
                {data.snapshot.reviewReasons.length > 0 && (
                  <div className="workspace-stack" aria-label={copy.reviewReasons}>
                    <h3>{copy.reviewReasons}</h3>
                    {data.snapshot.reviewReasons.map((code) => {
                      const explanation = (copy.policyReviewReasonLabels as Record<string, string>)[code] ?? code;
                      const action = correctiveActionForReason(code);
                      return (
                        <InlineNotice
                          key={code}
                          tone="warning"
                          message={explanation}
                          action={action ? (
                            action.kind === 'tab' ? (
                              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setActiveTab(action.tab)}>
                                {copy.policyCorrectiveActionLabel}: {action.label}
                              </button>
                            ) : (
                              <Link className="btn btn-secondary btn-sm" href={action.href}>
                                {copy.policyCorrectiveActionLabel}: {action.label}
                              </Link>
                            )
                          ) : undefined}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <InlineNotice tone="info" message={copy.complianceCheckerRequired} />
            )}
          </section>
        </div>
      )}

      {activeTab === 'policies' && (
        <div role="tabpanel" id="panel-policies" aria-labelledby="tab-policies" className="workspace-stack">
          <section className="card workspace-panel" aria-labelledby="customer-policy-versions-title">
            <div className="card-header">
              <h2 id="customer-policy-versions-title">{copy.policyReview}</h2>
              {reviewerRole && (
                <a className="btn btn-secondary btn-sm" href={policyExportUrl}>{copy.policyExportCsvBtn}</a>
              )}
            </div>
            {reviewerRole === 'maker' && (
              <form className="workspace-form-grid" onSubmit={(e) => void proposePolicyVersion(e)} style={{ marginBottom: 16 }}>
                <label className="workspace-field">
                  <span>{copy.opsPolicyVersion}</span>
                  <input name="versionCode" className="form-control" defaultValue="v2026-01" required />
                </label>
                <label className="workspace-field">
                  <span>{copy.customerLegalEntityRefLabel}</span>
                  <input name="legalEntityRef" className="form-control" defaultValue="nidhi-entity-01" required />
                </label>
                <label className="workspace-field">
                  <span>{copy.customerLegalRegimeLabel}</span>
                  <select
                    name="legalRegime"
                    className="form-control"
                    value={policyRegime}
                    onChange={(e) => setPolicyRegime(e.target.value)}
                  >
                    <option value="NIDHI_RULES_2014">NIDHI_RULES_2014</option>
                    <option value="NIDHI_RULES_2014_AMENDED_2022">NIDHI_RULES_2014_AMENDED_2022</option>
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{copy.customerPeriodFromLabel}</span>
                  <input name="appliesFrom" type="date" className="form-control" defaultValue={businessDate} required />
                </label>
                <label className="workspace-field">
                  <span>{copy.customerPeriodToLabel}</span>
                  <input name="appliesUntil" type="date" className="form-control" defaultValue="2027-12-31" required />
                </label>
                <div className="workspace-field workspace-field--full">
                  <span>{copy.wp28RegSourceRegisterLabel}</span>
                  <p className="workspace-cell-secondary">{copy.wp28RegSourcesAutoNote}</p>
                  <details>
                    <summary className="workspace-cell-secondary" style={{ cursor: 'pointer' }}>
                      {reviewedSources.length} {copy.customerRuleOutcomeLabel}
                    </summary>
                    <ul style={{ marginTop: 6, display: 'grid', gap: 4 }}>
                      {reviewedSources.map((src) => (
                        <li key={src.ruleId} className="workspace-cell-secondary">
                          <strong>{src.ruleId}</strong>: {src.title} — <a href={src.url} target="_blank" rel="noopener noreferrer">{src.statuteRef}</a>
                        </li>
                      ))}
                    </ul>
                  </details>
                </div>
                <div className="workspace-field workspace-field--full">
                  <EvidenceUploader
                    copy={copy}
                    activeBranchId={activeBranchId}
                    category="DOCUMENT"
                    subjectRef="policy-version-draft"
                    disabled={busy || !ready}
                    artifacts={policyArtifacts}
                    onUploaded={(artifact) => setPolicyArtifacts((prev) => [...prev, artifact])}
                  />
                </div>
                <div className="workspace-form-actions">
                  <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                    {copy.customerProposePolicyVersionBtn}
                  </button>
                </div>
              </form>
            )}
            <DataTable
              copy={copy}
              rows={filteredPolicies}
              columns={policyColumns}
              rowKey={(pv) => pv.id}
              caption={copy.policyReview}
              pageSize={10}
              emptyTitle={copy.noPolicyVersions}
              toolbar={(
                <FilterBar
                  copy={copy}
                  search={policySearch}
                  onSearchChange={setPolicySearch}
                  searchPlaceholder={copy.policySearchPlaceholder}
                  activeFilterCount={(policySearch ? 1 : 0) + (policyStatusFilter !== 'ALL' ? 1 : 0)}
                  onClear={() => {
                    setPolicySearch('');
                    setPolicyStatusFilter('ALL');
                  }}
                  selects={[
                    {
                      id: 'policy-status-filter',
                      label: copy.statusLabel,
                      value: policyStatusFilter,
                      onChange: setPolicyStatusFilter,
                      options: [
                        { value: 'ALL', label: copy.policyAllStatuses },
                        { value: 'PENDING', label: copy.policyPending },
                        { value: 'APPROVED', label: copy.policyApproved },
                        { value: 'EXPIRED', label: copy.policyExpiredStatus },
                        { value: 'REJECTED', label: copy.policyRejectedStatus },
                      ],
                    },
                  ]}
                />
              )}
            />
          </section>

          <section className="card workspace-panel" aria-labelledby="customer-policy-decisions-title">
            <div className="card-header">
              <h2 id="customer-policy-decisions-title">{copy.customerPolicyDecisionsTitle}</h2>
              {reviewerRole && (
                <a className="btn btn-secondary btn-sm" href={decisionExportUrl}>{copy.policyExportCsvBtn}</a>
              )}
            </div>
            <DataTable
              copy={copy}
              rows={filteredDecisions}
              columns={decisionColumns}
              rowKey={(dec) => dec.id}
              caption={copy.customerPolicyDecisionsTitle}
              pageSize={10}
              emptyTitle={copy.customerNoPolicyDecisions}
              toolbar={(
                <FilterBar
                  copy={copy}
                  search={decisionSearch}
                  onSearchChange={setDecisionSearch}
                  searchPlaceholder={copy.decisionSearchPlaceholder}
                  activeFilterCount={
                    (decisionSearch ? 1 : 0) +
                    (decisionStatusFilter !== 'ALL' ? 1 : 0) +
                    (decisionCommandFilter !== 'ALL' ? 1 : 0) +
                    (decisionConsumedFilter !== 'ALL' ? 1 : 0)
                  }
                  onClear={() => {
                    setDecisionSearch('');
                    setDecisionStatusFilter('ALL');
                    setDecisionCommandFilter('ALL');
                    setDecisionConsumedFilter('ALL');
                  }}
                  selects={[
                    {
                      id: 'decision-status-filter',
                      label: copy.statusLabel,
                      value: decisionStatusFilter,
                      onChange: setDecisionStatusFilter,
                      options: [
                        { value: 'ALL', label: copy.policyAllStatuses },
                        { value: 'ALLOW', label: copy.policyDecisionAllow },
                        { value: 'DENY', label: copy.policyDecisionDeny },
                        { value: 'REVIEW_REQUIRED', label: copy.policyDecisionReview },
                        { value: 'EXPIRED', label: copy.policyDecisionExpired },
                      ],
                    },
                    {
                      id: 'decision-command-filter',
                      label: copy.customerRequestTypeLabel,
                      value: decisionCommandFilter,
                      onChange: setDecisionCommandFilter,
                      options: [
                        { value: 'ALL', label: copy.policyAllCommands },
                        ...decisionCommands.map((cmd) => ({ value: cmd, label: commandLabel(cmd) })),
                      ],
                    },
                    {
                      id: 'decision-consumed-filter',
                      label: copy.customerConsumedTag,
                      value: decisionConsumedFilter,
                      onChange: setDecisionConsumedFilter,
                      options: [
                        { value: 'ALL', label: copy.policyConsumptionFilterAll },
                        { value: 'CONSUMED', label: copy.customerConsumedTag },
                        { value: 'UNCONSUMED', label: copy.policyUnconsumedTag },
                      ],
                    },
                  ]}
                />
              )}
            />
          </section>
        </div>
      )}

      {activeTab === 'evidence' && (
        <div role="tabpanel" id="panel-evidence" aria-labelledby="tab-evidence">
          <section className="card workspace-panel" id="customer-policy-evidence" aria-labelledby="customer-policy-evidence-title">
            <div className="card-header"><h2 id="customer-policy-evidence-title">{copy.customerEvidenceQueue}</h2></div>
            {!reviewerRole ? (
              <InlineNotice tone="info" message={copy.policyEvidenceReviewerOnly} />
            ) : (
              <div className="table-container">
                <table className="table">
                  <thead>
                    <tr>
                      <th>{copy.customerEvidenceDocumentRef}</th>
                      <th>{copy.customerRequestedByLabel}</th>
                      <th>{copy.statusLabel}</th>
                      <th>{copy.customerReviewEvidence}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.policyEvidence.length === 0 && (
                      <tr><td colSpan={4}>{copy.customerNoPolicyDecisions}</td></tr>
                    )}
                    {data.policyEvidence.map((item) => (
                      <tr key={item.id}>
                        <td>{item.evidenceRef}</td>
                        <td>{item.maker ?? copy.customerNone}</td>
                        <td>
                          <StatusBadge
                            status={item.status}
                            label={item.status === 'VERIFIED' ? copy.customerEvidenceVerified :
                              item.status === 'REJECTED' ? copy.customerReviewRejected : copy.customerReviewPending}
                          />
                        </td>
                        <td>
                          <details>
                            <summary>{copy.customerReviewEvidence}</summary>
                            <dl className="workspace-kv-list">
                              <div><dt>{copy.customerEvidenceRequest}</dt><dd><code>{item.id}</code></dd></div>
                              <div><dt>{copy.customerCommandLabel}</dt><dd>{item.targetKind}</dd></div>
                              <div><dt>{copy.fileChecksum}</dt><dd><code>{item.evidenceHash}</code></dd></div>
                              <div><dt>{copy.remarksLabel}</dt><dd>{item.reason}</dd></div>
                              {Object.entries(item.ruleOutcomes).map(([rule, outcome]) => (
                                <div key={rule}>
                                  <dt>{(copy.customerPolicyRuleNames as Record<string, string>)[rule]}</dt>
                                  <dd>{outcome === 'PASS' ? copy.customerRulePass : outcome === 'FAIL' ? copy.customerRuleFail : copy.customerRuleUnresolved}</dd>
                                </div>
                              ))}
                            </dl>
                            {item.canVerify && (
                              <form className="workspace-inline-form" onSubmit={(event) => {
                                event.preventDefault();
                                const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
                                const review = submitter?.value;
                                if (review !== 'VERIFIED' && review !== 'REJECTED') return;
                                void sendGovernanceCommand({
                                  command: 'verifyPolicyEvidence', evidenceId: item.id, review,
                                  notes: String(new FormData(event.currentTarget).get('notes') ?? ''),
                                });
                              }}>
                                <input name="notes" aria-label={copy.remarksLabel} className="form-control" required minLength={8} maxLength={500} />
                                <button type="submit" value="VERIFIED" className="btn btn-primary" disabled={busy || !ready}>{copy.customerEvidenceVerify}</button>
                                <button type="submit" value="REJECTED" className="btn btn-secondary" disabled={busy || !ready}>{copy.rejectButton}</button>
                              </form>
                            )}
                          </details>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === 'statutory' && (
        <div role="tabpanel" id="panel-statutory" aria-labelledby="tab-statutory" className="workspace-stack">
          <section className="card workspace-panel" aria-labelledby="customer-propose-statutory-title">
            <div className="card-header">
              <h2 id="customer-propose-statutory-title">{copy.customerProposeInputTitle}</h2>
              <Link
                href={`${NIDHI_CUSTOMER_COMPANY_SETUP_PATH}?branch=${encodeURIComponent(activeBranchId)}&section=financials`}
                className="btn btn-secondary btn-sm"
              >
                {copy.ph1NavCompanySetup}
              </Link>
            </div>
            {reviewerRole === 'maker' ? (
              <form className="workspace-form-grid" onSubmit={(e) => void proposeInput(e)}>
                <label className="workspace-field">
                  <span>{copy.opsValueDate}</span>
                  <input name="asOfDate" type="date" className="form-control" defaultValue={businessDate} required />
                </label>
                <label className="workspace-field">
                  <span>{copy.customerPeriodFromLabel}</span>
                  <input name="effectiveFrom" type="date" className="form-control" defaultValue={businessDate} required />
                </label>
                <label className="workspace-field">
                  <span>{copy.customerPeriodToLabel}</span>
                  <input name="effectiveTo" type="date" className="form-control" required />
                </label>
                <label className="workspace-field">
                  <span>{copy.rule14ReferenceDate}</span>
                  <input
                    name="approvedReserveReferenceDate"
                    type="date"
                    className="form-control"
                    defaultValue={data.snapshot?.expectedRule14ReferenceDate ?? businessDate}
                    required
                  />
                  <small className="workspace-cell-secondary">
                    {copy.rule14ReferenceDateHint}: {data.snapshot?.expectedRule14ReferenceDate ?? businessDate}
                  </small>
                </label>
                <label className="workspace-field">
                  <span>{copy.customerPaidUpEquityLabel}</span>
                  <input name="paidUpEquityShareCapital" className="form-control" placeholder="0.00" required />
                </label>
                <label className="workspace-field">
                  <span>{copy.customerNofLabel}</span>
                  <input name="netOwnedFunds" className="form-control" placeholder="0.00" required />
                </label>
                <label className="workspace-field">
                  <span>{copy.customerReserveHeldLabel}</span>
                  <input name="eligibleUnencumberedReserve" className="form-control" placeholder="0.00" required />
                </label>
                <label className="workspace-field">
                  <span>{copy.customerNpaGrossLabel}</span>
                  <input name="npaGrossAmount" className="form-control" placeholder="0.00" required />
                </label>
                <label className="workspace-field">
                  <span>{copy.customerNpaProvisionLabel}</span>
                  <input name="npaProvisionHeld" className="form-control" placeholder="0.00" required />
                </label>
                <label className="workspace-field">
                  <span>{copy.customerSourceDocRefLabel}</span>
                  <input name="sourceDocumentRef" className="form-control" required />
                </label>
                <label className="workspace-field">
                  <span>{copy.customerCaReviewerLabel}</span>
                  <input name="caReviewerId" className="form-control" defaultValue="ca-sandbox-01" required />
                  <small className="workspace-cell-secondary">{copy.caReviewerIdFormatHint}</small>
                </label>
                <div className="workspace-field workspace-field--full">
                  <EvidenceUploader
                    copy={copy}
                    activeBranchId={activeBranchId}
                    category="DOCUMENT"
                    subjectRef="statutory-ca-certificate"
                    disabled={busy || !ready}
                    artifacts={statutoryArtifacts}
                    onUploaded={(artifact) => setStatutoryArtifacts((prev) => [...prev, artifact])}
                  />
                </div>
                <div className="workspace-form-actions">
                  <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                    {copy.customerProposeInputTitle}
                  </button>
                </div>
              </form>
            ) : (
              <InlineNotice tone="info" message={copy.customerMakerRequiredNote} />
            )}
          </section>

          <section className="card workspace-panel" aria-labelledby="customer-statutory-inputs-title">
            <div className="card-header">
              <h2 id="customer-statutory-inputs-title">{copy.customerStatutoryInputsTitle}</h2>
            </div>
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>{copy.opsValueDate}</th>
                    <th>{copy.customerSourceDocRefLabel}</th>
                    <th>{copy.customerNofLabel}</th>
                    <th>{copy.customerNpaGrossLabel}</th>
                    <th>{copy.statusLabel}</th>
                    {reviewerRole === 'checker' && <th>{copy.customerActionsLabel}</th>}
                  </tr>
                </thead>
                <tbody>
                  {data.statutoryInputs.length === 0 ? (
                    <tr><td colSpan={reviewerRole === 'checker' ? 6 : 5}>{copy.customerNoStatutoryInputs}</td></tr>
                  ) : data.statutoryInputs.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <div>{item.asOfDate}</div>
                        <div className="workspace-cell-secondary">
                          {item.makerUnknown ? copy.wp28UnknownLegacyActor : (item.makerName ?? copy.customerNone)}
                        </div>
                      </td>
                      <td>{item.sourceDocumentRef}</td>
                      <td>{item.netOwnedFunds}</td>
                      <td>{item.npaGrossAmount}</td>
                      <td>
                        <StatusBadge
                          status={item.approved ? 'APPROVED' : 'PENDING'}
                          label={item.approved ? copy.policyApproved : copy.policyPending}
                        />
                        {item.approved && (
                          <div className="workspace-cell-secondary">
                            {item.checkerUnknown ? copy.wp28UnknownLegacyActor : (item.checkerName ?? '')}
                          </div>
                        )}
                      </td>
                      {reviewerRole === 'checker' && (
                        <td>
                          {!item.approved ? (
                            <details>
                              <summary>{copy.customerReviewEvidence}</summary>
                              <dl className="workspace-kv-list">
                                <div><dt>{copy.customerPeriodFromLabel}</dt><dd>{item.effectiveFrom}</dd></div>
                                <div><dt>{copy.customerPeriodToLabel}</dt><dd>{item.effectiveTo}</dd></div>
                                <div><dt>{copy.customerPaidUpEquityLabel}</dt><dd>{item.paidUpEquityShareCapital}</dd></div>
                                <div><dt>{copy.customerReserveHeldLabel}</dt><dd>{item.eligibleUnencumberedReserve}</dd></div>
                                <div><dt>{copy.rule14ReferenceDate}</dt><dd>{item.approvedReserveReferenceDate}</dd></div>
                                <div><dt>{copy.customerNpaProvisionLabel}</dt><dd>{item.npaProvisionHeld}</dd></div>
                                <div><dt>{copy.customerCaReviewerLabel}</dt><dd>{item.caReviewerId}</dd></div>
                                {item.csReviewerId && <div><dt>{copy.customerCsReviewerLabel}</dt><dd>{item.csReviewerId}</dd></div>}
                              </dl>
                              <button
                                type="button"
                                className="btn btn-secondary"
                                disabled={busy || !ready}
                                onClick={() => {
                                  void sendGovernanceCommand({
                                    command: 'approveStatutoryInput',
                                    statutoryInputId: item.id,
                                  });
                                }}
                              >
                                {copy.customerApproveInputBtn}
                              </button>
                            </details>
                          ) : copy.customerNone}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {activeTab === 'reports' && (
        <div role="tabpanel" id="panel-reports" aria-labelledby="tab-reports" className="workspace-stack">
          <section className="card workspace-panel" aria-labelledby="customer-report-catalogue-title">
            <div className="card-header">
              <h2 id="customer-report-catalogue-title">{copy.reportCatalogue}</h2>
              <label className="workspace-preference">
                <span>{copy.forecastAsOf}</span>
                <input
                  type="date"
                  className="form-control"
                  value={reportAsOf}
                  max={businessDate}
                  onChange={(e) => setReportAsOf(e.target.value)}
                />
              </label>
            </div>
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>{copy.reportCode}</th>
                    <th>{copy.reportBasis}</th>
                    <th>{copy.reportScope}</th>
                    <th>{copy.reportSignoff}</th>
                    <th>{copy.customerActionsLabel}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.reportCatalogue.map((rep) => {
                    const params = new URLSearchParams({
                      report: rep.code,
                      asOf: reportAsOf || businessDate,
                      branchId: activeBranchId,
                    });
                    return (
                      <tr key={rep.code}>
                        <td>
                          {rep.code === 'LOAN_OUTSTANDING_AND_OVERDUE' ? copy.customerReportPostedPrincipal : rep.code}
                          {rep.currentOnly && <div className="workspace-cell-secondary">{copy.customerReportCurrentRegister}</div>}
                        </td>
                        <td>{rep.basis}</td>
                        <td>{rep.scope}</td>
                        <td>{rep.requiresCaCsSignoff ? copy.policySignoffRequired : copy.policySignoffNotRequired}</td>
                        <td>
                          {!rep.canDownload ? copy.customerReportAccessRequired
                            : rep.currentOnly && reportAsOf && reportAsOf !== businessDate ? copy.customerReportCurrentRegister : (
                              <a
                                className="btn btn-secondary"
                                href={`${NIDHI_CUSTOMER_GOVERNANCE_API_PATH}?${params}`}
                              >
                                {copy.customerDownloadCsvBtn}
                              </a>
                            )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
          <CustomerRecoveryReportsPanel
            copy={copy}
            reviewerRole={reviewerRole}
            ready={ready}
            businessDate={businessDate}
            activeBranchId={activeBranchId}
            recoveryAndExports={data.recoveryAndExports}
            sendGovernanceCommand={sendGovernanceCommand}
          />
        </div>
      )}

      {activeTab === 'regulatoryLibrary' && data.wp29 && (
        <div role="tabpanel" id="panel-regulatoryLibrary" aria-labelledby="tab-regulatoryLibrary">
          <RegulatoryLibraryPanel
            copy={copy}
            activeBranchId={activeBranchId}
            reviewerRole={reviewerRole}
            completeness={data.wp29.sourceCompleteness}
            inventory={data.wp29.sourceInventory}
            artifacts={data.wp29.sourceArtifacts}
            onMutated={() => router.refresh()}
          />
        </div>
      )}

      {activeTab === 'applicability' && data.wp29 && (
        <div role="tabpanel" id="panel-applicability" aria-labelledby="tab-applicability">
          <CompanyApplicabilityPanel
            copy={copy}
            activeBranchId={activeBranchId}
            reviewerRole={reviewerRole}
            profiles={data.wp29.applicabilityProfiles}
            onMutated={() => router.refresh()}
          />
        </div>
      )}

      {activeTab === 'policyCompare' && (
        <div role="tabpanel" id="panel-policyCompare" aria-labelledby="tab-policyCompare">
          <PolicyComparisonPanel
            copy={copy}
            activeBranchId={activeBranchId}
            policies={data.policyVersions}
          />
        </div>
      )}

      {activeTab === 'provenance' && data.wp29 && (
        <div role="tabpanel" id="panel-provenance" aria-labelledby="tab-provenance">
          <HistoricalProvenanceBanner
            copy={copy}
            activeBranchId={activeBranchId}
            reviewerRole={reviewerRole}
            annotations={data.wp29.provenanceAnnotations}
            onMutated={() => router.refresh()}
          />
        </div>
      )}

      {activeTab === 'governanceOps' && data.governanceOps && (
        <div role="tabpanel" id="panel-governanceOps" aria-labelledby="tab-governanceOps">
          <CustomerGovernanceOpsPanel
            copy={copy}
            reviewerRole={reviewerRole}
            ready={ready}
            activeBranchId={activeBranchId}
            governanceOps={data.governanceOps}
            sendGovernanceCommand={sendGovernanceCommand}
          />
        </div>
      )}

      {/* Policy Version Details Drawer */}
      <Drawer
        open={Boolean(selectedPolicy)}
        onClose={() => setSelectedPolicyId(null)}
        title={selectedPolicy ? `${copy.policyDetailsTitle}: ${selectedPolicy.versionCode}` : copy.policyDetailsTitle}
        subtitle={selectedPolicy ? `${selectedPolicy.legalEntityRef} · ${selectedPolicy.legalRegime}` : undefined}
        wide
        closeLabel={copy.customerCloseBtn}
      >
        {selectedPolicy && (
          <div className="workspace-stack">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              {policyStatusBadge(selectedPolicy)}
              <span className="workspace-cell-secondary">
                {selectedPolicy.appliesFrom} – {selectedPolicy.appliesUntil}
              </span>
            </div>

            <dl className="workspace-kv-list">
              <div><dt>{copy.customerLegalEntityRefLabel}</dt><dd>{selectedPolicy.legalEntityRef}</dd></div>
              <div><dt>{copy.customerLegalRegimeLabel}</dt><dd>{selectedPolicy.legalRegime}</dd></div>
              <div>
                <dt>{copy.policyProposedByLabel}</dt>
                <dd>{selectedPolicy.maker ?? copy.wp28UnknownLegacyActor} ({selectedPolicy.makerBranchId})</dd>
              </div>
              <div>
                <dt>{copy.policyApprovedByLabel}</dt>
                <dd>
                  {selectedPolicy.checker
                    ? `${selectedPolicy.checker} (${selectedPolicy.checkerBranchId ?? ''})`
                    : selectedPolicy.approved
                      ? copy.wp28UnknownLegacyActor
                      : copy.customerNone}
                </dd>
              </div>
            </dl>
            <details className="workspace-panel">
              <summary className="workspace-cell-secondary" style={{ cursor: 'pointer' }}>{copy.wp28AdvancedTechnicalSummary}</summary>
              <dl className="workspace-kv-list" style={{ marginTop: 8 }}>
                <div><dt>{copy.approvalHash}</dt><dd><code>{selectedPolicy.evidenceHash}</code></dd></div>
                <div><dt>{copy.policySignedEvidenceHashLabel}</dt><dd><code>{selectedPolicy.signedEvidenceHash ?? copy.customerNone}</code></dd></div>
              </dl>
            </details>

            {selectedPolicy.rejection && (
              <InlineNotice
                tone="danger"
                message={`${copy.policyRejectedByLabel}: ${selectedPolicy.rejection.checker ?? copy.customerNone} (${selectedPolicy.rejection.rejectedAt}) — ${selectedPolicy.rejection.reason}`}
              />
            )}

            <section className="workspace-stack">
              <h3>{copy.policyRuleOutcomesTitle}</h3>
              <div className="table-container">
                <table className="table">
                  <thead>
                    <tr>
                      <th>{copy.customerRuleOutcomeLabel}</th>
                      <th>{copy.customerSourceSectionLabel}</th>
                      <th>{copy.customerSourceUrlLabel}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ALL_RULE_IDS.map((ruleId) => {
                      const src = selectedPolicy.sourceRegister.find((s) => s.ruleId === ruleId);
                      return (
                        <tr key={ruleId}>
                          <td><strong>{ruleId}</strong> — {(copy.customerPolicyRuleNames as Record<string, string>)[ruleId]}</td>
                          <td>{src?.section ?? copy.customerNone}</td>
                          <td>
                            {src?.url ? (
                              <a href={src.url} target="_blank" rel="noopener noreferrer">{src.url}</a>
                            ) : copy.customerNone}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="workspace-stack">
              <h3>{copy.policyConfiguredParamsTitle}</h3>
              {selectedPolicy.configuredParameters.lendingTerms.length === 0 &&
              !selectedPolicy.configuredParameters.depositLimits &&
              !selectedPolicy.configuredParameters.shareTerms ? (
                <p className="workspace-muted">{copy.policyNoParamsConfigured}</p>
              ) : (
                <div className="workspace-stack">
                  {selectedPolicy.configuredParameters.lendingTerms.length > 0 && (
                    <div className="table-container">
                      <table className="table">
                        <thead>
                          <tr>
                            <th>Collateral</th>
                            <th>Max LTV %</th>
                            <th>Max Tenure</th>
                            <th>Rate Spread %</th>
                            <th>Exposure Cap</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selectedPolicy.configuredParameters.lendingTerms.map((lt) => (
                            <tr key={lt.id}>
                              <td>{lt.collateralClass}</td>
                              <td>{lt.maxLtvPct}%</td>
                              <td>{lt.maxTenureMonths}m</td>
                              <td>{lt.maxRateSpreadPct}%</td>
                              <td>{lt.memberExposureCap}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {selectedPolicy.configuredParameters.depositLimits && (
                    <dl className="workspace-kv-list">
                      <div><dt>FD / RD Tenure</dt><dd>{selectedPolicy.configuredParameters.depositLimits.minimumFdMonths}–{selectedPolicy.configuredParameters.depositLimits.maximumMonths}m / {selectedPolicy.configuredParameters.depositLimits.minimumRdMonths}m+</dd></div>
                      <div><dt>Max Rate / Liability</dt><dd>{selectedPolicy.configuredParameters.depositLimits.maximumRate}% / {selectedPolicy.configuredParameters.depositLimits.maximumDepositLiability}</dd></div>
                    </dl>
                  )}
                  {selectedPolicy.configuredParameters.shareTerms && (
                    <dl className="workspace-kv-list">
                      <div><dt>Share Nominal Value</dt><dd>{selectedPolicy.configuredParameters.shareTerms.nominalValue}</dd></div>
                      <div><dt>Min FD / RD Shares</dt><dd>{selectedPolicy.configuredParameters.shareTerms.minimumFdShares} / {selectedPolicy.configuredParameters.shareTerms.minimumRdShares}</dd></div>
                    </dl>
                  )}
                </div>
              )}
            </section>

            <section className="workspace-stack">
              <h3>{copy.policyAvailableDocsTitle}</h3>
              {selectedPolicy.availableDocuments.length === 0 ? (
                <p className="workspace-muted">{copy.policyNoDocsAvailable}</p>
              ) : (
                <ul className="workspace-stack">
                  {selectedPolicy.availableDocuments.map((doc, idx) => (
                    <li key={`${doc.kind}-${doc.ref}-${idx}`}>
                      <strong>{doc.label}</strong> — <code>{doc.hash ?? doc.ref}</code>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="workspace-stack">
              <h3>{copy.policyApprovalHistoryTitle}</h3>
              <ul className="workspace-stack">
                {selectedPolicy.approvalHistory.map((item, idx) => (
                  <li key={`${item.event}-${idx}`}>
                    <strong>{item.event}</strong> · {item.actor ?? copy.wp28UnknownLegacyActor} · {item.at.slice(0, 19).replace('T', ' ')}
                    {item.note && <div className="workspace-cell-secondary">{item.historicalNote ? copy.policyHistoricalGapNote : item.note}</div>}
                  </li>
                ))}
              </ul>
            </section>

            {selectedPolicy.canApprove && (
              <section className="card workspace-panel">
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                  <input
                    type="checkbox"
                    checked={checkerReviewConfirmed}
                    onChange={(e) => setCheckerReviewConfirmed(e.target.checked)}
                  />
                  <span>{copy.policyReviewChecklistLabel}</span>
                </label>
                <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy || !ready || !checkerReviewConfirmed}
                    onClick={() => void sendGovernanceCommand({
                      command: 'approvePolicyVersion',
                      versionId: selectedPolicy.id,
                      reviewedConfirmed: true,
                    })}
                  >
                    {copy.customerApprovePolicyVersionBtn}
                  </button>
                </div>
                {selectedPolicy.canReject && (
                  <form
                    className="workspace-inline-form"
                    style={{ marginTop: 12 }}
                    onSubmit={(e) => {
                      e.preventDefault();
                      void sendGovernanceCommand({
                        command: 'rejectPolicyVersion',
                        versionId: selectedPolicy.id,
                        reason: rejectReason,
                      });
                    }}
                  >
                    <input
                      className="form-control"
                      aria-label={copy.policyRejectReasonLabel}
                      placeholder={copy.policyRejectReasonLabel}
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      minLength={8}
                      maxLength={500}
                      required
                    />
                    <button type="submit" className="btn btn-secondary" disabled={busy || !ready || rejectReason.trim().length < 8}>
                      {copy.policyRejectBtn}
                    </button>
                  </form>
                )}
              </section>
            )}
          </div>
        )}
      </Drawer>

      {/* Recorded Policy Decision Details Drawer */}
      <Drawer
        open={Boolean(selectedDecision)}
        onClose={() => setSelectedDecisionId(null)}
        title={selectedDecision ? `${copy.policyDecisionDetailsTitle}: ${commandLabel(selectedDecision.command)}` : copy.policyDecisionDetailsTitle}
        subtitle={selectedDecision && selectedDecision.subjectLabel !== selectedDecision.subjectRef ? selectedDecision.subjectLabel : undefined}
        wide
        closeLabel={copy.customerCloseBtn}
      >
        {selectedDecision && (
          <div className="workspace-stack">
            <div>{decisionStatusBadge(selectedDecision)}</div>

            {reviewerRole && (
              <details>
                <summary className="workspace-cell-secondary">{copy.wp28AdvancedTechnicalSummary}</summary>
                <dl className="workspace-kv-list">
                  <div><dt>{copy.customerDecisionIdLabel}</dt><dd><code>{selectedDecision.id}</code></dd></div>
                  <div><dt>{copy.wp28DecisionReference}</dt><dd><code>{selectedDecision.decisionRef}</code></dd></div>
                  <div><dt>{copy.customerCommandLabel}</dt><dd>{selectedDecision.command}</dd></div>
                  <div><dt>{copy.customerSubjectRefLabel}</dt><dd><code>{selectedDecision.subjectRef}</code></dd></div>
                  <div><dt>{copy.remarksLabel}</dt><dd>{selectedDecision.reason ?? copy.customerNone}</dd></div>
                  {selectedDecision.verifiedEvidence && (
                    <div><dt>{copy.fileChecksum}</dt><dd><code>{selectedDecision.verifiedEvidence.evidenceHash}</code></dd></div>
                  )}
                  {selectedDecision.financialEvent && (
                    <div><dt>{copy.policyLinkedEventLabel}</dt><dd>
                      <code>{selectedDecision.financialEvent.id} · {selectedDecision.financialEvent.kind} · {selectedDecision.financialEvent.sourceRef}</code>
                    </dd></div>
                  )}
                </dl>
              </details>
            )}
            <dl className="workspace-kv-list">
              <div>
                <dt>{copy.policyLinkedVersionLabel}</dt>
                <dd>
                  {selectedDecision.policyVersionCode ? (
                    <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                      <span>{selectedDecision.policyVersionCode} ({selectedDecision.legalEntityRef})</span>
                      {selectedDecision.policyVersionId && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            const targetId = selectedDecision.policyVersionId!;
                            setSelectedDecisionId(null);
                            setSelectedPolicyId(targetId);
                          }}
                        >
                          {copy.policyOpenPolicyBtn}
                        </button>
                      )}
                    </span>
                  ) : copy.customerNone}
                </dd>
              </div>
              <div><dt>{copy.policyProposedByLabel}</dt><dd>{selectedDecision.maker ?? copy.customerNone}</dd></div>
              <div><dt>{copy.policyApprovedByLabel}</dt><dd>{selectedDecision.checker ?? copy.customerNone}</dd></div>
              <div><dt>{copy.opsValueDate}</dt><dd>{selectedDecision.evaluatedAt}</dd></div>
              <div><dt>{copy.policyExpiryLabel}</dt><dd>{selectedDecision.expiresAt ?? copy.customerNone}</dd></div>
            </dl>

            <section className="workspace-stack">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <h3>{copy.policyRuleOutcomesTitle}</h3>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setInspectSnapshotId(selectedDecision.evaluationSnapshotId ?? null);
                    setInspectDecisionId(selectedDecision.id);
                  }}
                >
                  {copy.wp29InspectClausesBtn}
                </button>
              </div>
              {selectedDecision.isHistoricalLegacy && Object.keys(selectedDecision.ruleOutcomes).length === 0 && (
                <InlineNotice tone="warning" message={copy.wp29HistoricalClauseUnavailableMsg} />
              )}
              {selectedDecision.clauseResults && selectedDecision.clauseResults.length > 0 ? (
                <dl className="workspace-kv-list">
                  {selectedDecision.clauseResults.map((clause) => (
                    <div key={clause.clauseCode}>
                      <dt><strong>{clause.clauseCode}</strong> — {clause.citation}</dt>
                      <dd>{clause.status} · {clause.observed}</dd>
                    </div>
                  ))}
                </dl>
              ) : Object.keys(selectedDecision.ruleOutcomes).length > 0 ? (
                <dl className="workspace-kv-list">
                  {Object.entries(selectedDecision.ruleOutcomes).map(([rule, outcome]) => (
                    <div key={rule}>
                      <dt><strong>{rule}</strong> — {(copy.customerPolicyRuleNames as Record<string, string>)[rule] ?? rule}</dt>
                      <dd>{outcome === 'PASS' ? copy.customerRulePass : outcome === 'FAIL' ? copy.customerRuleFail : copy.customerRuleUnresolved}</dd>
                    </div>
                  ))}
                </dl>
              ) : selectedDecision.evaluatedRules.length > 0 ? (
                <dl className="workspace-kv-list">
                  {selectedDecision.evaluatedRules.map((rule) => (
                    <div key={rule}>
                      <dt><strong>{rule}</strong> — {(copy.customerPolicyRuleNames as Record<string, string>)[rule] ?? rule}</dt>
                      <dd>{copy.wp29UnknownHistoricalLabel}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="workspace-muted">{copy.wp29HistoricalClauseUnavailableMsg}</p>
              )}
            </section>

            <section className="workspace-stack">
              <h3>{copy.policyVerifiedEvidenceTitle}</h3>
              {selectedDecision.verifiedEvidence ? (
                <dl className="workspace-kv-list">
                  <div><dt>{copy.customerEvidenceRefLabel}</dt><dd>{selectedDecision.verifiedEvidence.evidenceRef}</dd></div>
                  <div><dt>{copy.remarksLabel}</dt><dd>{selectedDecision.verifiedEvidence.reason}</dd></div>
                  <div><dt>{copy.policyApprovedByLabel}</dt><dd>{selectedDecision.verifiedEvidence.verifiedBy ?? copy.customerNone}</dd></div>
                </dl>
              ) : (
                <p className="workspace-muted">{copy.policyNoVerifiedEvidence}</p>
              )}
            </section>

            <section className="workspace-stack">
              <h3>{copy.policyLinkedEventLabel}</h3>
              {selectedDecision.financialEvent ? (
                <dl className="workspace-kv-list">
                  <div><dt>{copy.opsValueDate}</dt><dd>{selectedDecision.financialEvent.businessDate}</dd></div>
                </dl>
              ) : (
                <p className="workspace-muted">{copy.policyNoLinkedEvent}</p>
              )}
            </section>

            <section className="workspace-stack">
              <h3>{copy.policyCrossNavTitle}</h3>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {moduleHref(selectedDecision.subjectModule) && (
                  <Link className="btn btn-secondary btn-sm" href={moduleHref(selectedDecision.subjectModule)!}>
                    {copy.policyOpenSubjectBtn}
                  </Link>
                )}
                <Link className="btn btn-secondary btn-sm" href={workspaceHref(NIDHI_CUSTOMER_APPROVALS_PATH)}>
                  {copy.policyOpenApprovalsBtn}
                </Link>
                <Link className="btn btn-secondary btn-sm" href={workspaceHref(NIDHI_CUSTOMER_ACCOUNTING_PATH)}>
                  {copy.policyOpenAccountingBtn}
                </Link>
              </div>
            </section>
          </div>
        )}
      </Drawer>
      {inspectDecisionId && (
        <TransactionComplianceDrawer
          copy={copy}
          activeBranchId={activeBranchId}
          decisionId={inspectDecisionId}
          snapshotId={inspectSnapshotId}
          onClose={() => {
            setInspectDecisionId(null);
            setInspectSnapshotId(null);
          }}
        />
      )}
    </div>
  );
}
