export type ShareLifecycleStepKey =
  | 'requested'
  | 'subscriptionApproval'
  | 'paymentSettlement'
  | 'allotmentApproval'
  | 'allottedRegister'
  | 'certificateIssued';

const SHARE_STAGE_RANK: Record<string, number> = {
  EXECUTED: 6,
  AUTHORIZED: 5,
  IN_REVIEW: 4,
  SUBMITTED: 3,
  RETURNED: 2,
  DRAFT: 1,
  REJECTED: 0,
};

export function extractTargetApplicationId(payloadJson: unknown): string | null {
  if (!payloadJson || typeof payloadJson !== 'object' || Array.isArray(payloadJson)) return null;
  const raw = (payloadJson as Record<string, unknown>).applicationId;
  return typeof raw === 'string' && raw.trim() ? raw.trim() : null;
}

export function selectBestShareWorkflow<
  T extends {
    id: string;
    stage: string;
    revision: number;
    updatedAt?: Date | string | null;
    expiresAt?: Date | string | null;
    payloadJson?: unknown;
    subjectRef?: string;
  },
>(candidates: T[], applicationId: string) {
  const now = Date.now();
  const matched = candidates.filter((w) => {
    const payloadAppId = extractTargetApplicationId(w.payloadJson);
    if (payloadAppId) return payloadAppId === applicationId;
    return w.subjectRef === applicationId;
  });
  const effectiveRank = (w: T) => {
    if (w.stage === 'AUTHORIZED' && w.expiresAt && new Date(w.expiresAt).getTime() <= now) {
      return 2.5;
    }
    return SHARE_STAGE_RANK[w.stage] ?? 0;
  };
  const updatedMs = (w: T) => (w.updatedAt ? new Date(w.updatedAt).getTime() : 0);
  matched.sort((a, b) => {
    const rankDiff = effectiveRank(b) - effectiveRank(a);
    if (rankDiff !== 0) return rankDiff;
    const revDiff = b.revision - a.revision;
    if (revDiff !== 0) return revDiff;
    return updatedMs(b) - updatedMs(a);
  });
  const best = matched[0] ?? null;
  const duplicatePending = best && ['EXECUTED', 'AUTHORIZED', 'IN_REVIEW', 'SUBMITTED'].includes(best.stage)
    ? matched.filter((w) => w.id !== best.id && ['DRAFT', 'SUBMITTED', 'IN_REVIEW', 'RETURNED'].includes(w.stage))
    : [];
  return {
    best,
    duplicatePending,
    staleCount: duplicatePending.length,
    allMatches: matched,
  };
}

export type ShareLifecycleStepStatus = 'DONE' | 'CURRENT' | 'PENDING' | 'BLOCKED';
export type ShareLifecycleRole = 'MAKER' | 'CHECKER' | 'COMPLETED';

export type ShareTransactionLifecycle = {
  stage:
    | 'SUBSCRIPTION_SUBMIT_PENDING'
    | 'SUBSCRIPTION_APPROVAL_PENDING'
    | 'PAYMENT_PENDING'
    | 'PAYMENT_SETTLEMENT_PENDING'
    | 'ALLOTMENT_SUBMIT_PENDING'
    | 'ALLOTMENT_APPROVAL_PENDING'
    | 'ALLOTMENT_READY'
    | 'ALLOTTED'
    | 'CERTIFICATE_ISSUED';
  responsibleRole: ShareLifecycleRole;
  pendingActionCode: string;
  nextStageCode: string;
  steps: Array<{
    key: ShareLifecycleStepKey;
    status: ShareLifecycleStepStatus;
    responsibleRole: ShareLifecycleRole;
  }>;
};

export function buildShareTransactionLifecycle(input: {
  funded: boolean;
  allotted: boolean;
  certificateIssued: boolean;
  subscriptionWorkflowStage: string | null;
  allotmentWorkflowStage: string | null;
  hasConfirmedBankCredit: boolean;
  hasStagedBankCredit: boolean;
}): ShareTransactionLifecycle {
  const {
    funded,
    allotted,
    certificateIssued,
    subscriptionWorkflowStage,
    allotmentWorkflowStage,
    hasConfirmedBankCredit,
    hasStagedBankCredit,
  } = input;

  const subApproved = funded || subscriptionWorkflowStage === 'AUTHORIZED' || subscriptionWorkflowStage === 'EXECUTED';
  const subSubmitted = subApproved || subscriptionWorkflowStage === 'SUBMITTED' || subscriptionWorkflowStage === 'IN_REVIEW';
  const allotApproved = allotted || allotmentWorkflowStage === 'AUTHORIZED' || allotmentWorkflowStage === 'EXECUTED';
  const allotSubmitted = allotApproved || allotmentWorkflowStage === 'SUBMITTED' || allotmentWorkflowStage === 'IN_REVIEW';

  let stage: ShareTransactionLifecycle['stage'];
  let responsibleRole: ShareLifecycleRole;
  let pendingActionCode: string;
  let nextStageCode: string;

  if (certificateIssued) {
    stage = 'CERTIFICATE_ISSUED';
    responsibleRole = 'COMPLETED';
    pendingActionCode = 'COMPLETE';
    nextStageCode = 'NONE';
  } else if (allotted) {
    stage = 'ALLOTTED';
    responsibleRole = 'CHECKER';
    pendingActionCode = 'ISSUE_CERTIFICATE';
    nextStageCode = 'CERTIFICATE_ISSUED';
  } else if (funded) {
    if (!allotSubmitted) {
      stage = 'ALLOTMENT_SUBMIT_PENDING';
      responsibleRole = 'MAKER';
      pendingActionCode = 'SUBMIT_ALLOTMENT';
      nextStageCode = 'ALLOTMENT_APPROVAL';
    } else if (!allotApproved) {
      stage = 'ALLOTMENT_APPROVAL_PENDING';
      responsibleRole = 'CHECKER';
      pendingActionCode = 'APPROVE_ALLOTMENT';
      nextStageCode = 'SHARES_ALLOTTED';
    } else {
      stage = 'ALLOTMENT_READY';
      responsibleRole = 'CHECKER';
      pendingActionCode = 'EXECUTE_ALLOTMENT';
      nextStageCode = 'SHARES_ALLOTTED';
    }
  } else if (!subSubmitted) {
    stage = 'SUBSCRIPTION_SUBMIT_PENDING';
    responsibleRole = 'MAKER';
    pendingActionCode = 'SUBMIT_SUBSCRIPTION';
    nextStageCode = 'SUBSCRIPTION_APPROVAL';
  } else if (!subApproved) {
    stage = 'SUBSCRIPTION_APPROVAL_PENDING';
    responsibleRole = 'CHECKER';
    pendingActionCode = 'APPROVE_SUBSCRIPTION';
    nextStageCode = hasConfirmedBankCredit ? 'PAYMENT_SETTLEMENT' : 'PAYMENT_RECEIPT';
  } else if (!hasConfirmedBankCredit && !hasStagedBankCredit) {
    stage = 'PAYMENT_PENDING';
    responsibleRole = 'MAKER';
    pendingActionCode = 'SUBMIT_PAYMENT';
    nextStageCode = 'PAYMENT_SETTLEMENT';
  } else {
    stage = 'PAYMENT_SETTLEMENT_PENDING';
    responsibleRole = 'CHECKER';
    pendingActionCode = 'CONFIRM_AND_POST_PAYMENT';
    nextStageCode = 'ALLOTMENT_SUBMIT';
  }

  const steps: ShareTransactionLifecycle['steps'] = [
    { key: 'requested', status: 'DONE', responsibleRole: 'MAKER' },
    {
      key: 'subscriptionApproval',
      status: subApproved ? 'DONE' : stage === 'SUBSCRIPTION_SUBMIT_PENDING' || stage === 'SUBSCRIPTION_APPROVAL_PENDING' ? 'CURRENT' : 'PENDING',
      responsibleRole: subSubmitted ? 'CHECKER' : 'MAKER',
    },
    {
      key: 'paymentSettlement',
      status: funded ? 'DONE' : stage === 'PAYMENT_PENDING' || stage === 'PAYMENT_SETTLEMENT_PENDING' ? 'CURRENT' : 'PENDING',
      responsibleRole: hasConfirmedBankCredit || hasStagedBankCredit ? 'CHECKER' : 'MAKER',
    },
    {
      key: 'allotmentApproval',
      status: allotApproved ? 'DONE' : ['ALLOTMENT_SUBMIT_PENDING', 'ALLOTMENT_APPROVAL_PENDING'].includes(stage) ? 'CURRENT' : 'PENDING',
      responsibleRole: allotSubmitted ? 'CHECKER' : 'MAKER',
    },
    {
      key: 'allottedRegister',
      status: allotted ? 'DONE' : stage === 'ALLOTMENT_READY' ? 'CURRENT' : 'PENDING',
      responsibleRole: 'CHECKER',
    },
    {
      key: 'certificateIssued',
      status: certificateIssued ? 'DONE' : stage === 'ALLOTTED' ? 'CURRENT' : 'PENDING',
      responsibleRole: 'CHECKER',
    },
  ];

  return { stage, responsibleRole, pendingActionCode, nextStageCode, steps };
}
