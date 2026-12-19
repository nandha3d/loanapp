import {
  ChecklistTimeline,
  DashboardIllustration,
  PanelCard,
  StatusBadge,
  type ChecklistStepItem,
  type UiTone,
} from '@/components/nidhi/ui';
import type { MemberLifecycleSnapshot } from '@/lib/nidhi/membership/onboardingPolicy';
import type { Labels } from './onboardingUi';

function roleLabel(copy: Labels, role: MemberLifecycleSnapshot['responsibleRole']) {
  const m = copy.memberOnboarding;
  if (role === 'MAKER') return m.roleMaker;
  if (role === 'CHECKER') return m.roleChecker;
  return m.roleCompleted;
}

function actionCopy(copy: Labels, code: string) {
  const m = copy.memberOnboarding;
  const map: Record<string, string> = {
    COMPLETE_DRAFT: m.actionCompleteDraft,
    RESOLVE_DUPLICATES: m.actionResolveDuplicates,
    VERIFY_KYC: m.actionVerifyKyc,
    PREPARE_MEMBERSHIP: m.actionPrepareMembership,
    REVIEW_MEMBERSHIP: m.actionReviewMembership,
    REQUEST_ADMISSION_SHARES: m.actionRequestAdmissionShares,
    SETTLE_SHARE_PAYMENT: m.actionSettleSharePayment,
    ALLOT_ADMISSION_SHARES: m.actionAllotAdmissionShares,
    ACTIVATE_MEMBERSHIP: m.actionActivateMembership,
    USE_MEMBER_SERVICES: m.actionUseServices,
    CORRECT_RETURNED: m.actionCorrectReturned,
    CLOSED: m.actionClosed,
  };
  return map[code] ?? m.actionCompleteDraft;
}

function nextStageCopy(copy: Labels, code: string) {
  const m = copy.memberOnboarding;
  const map: Record<string, string> = {
    KYC_VERIFICATION: m.nextStageKyc,
    MEMBERSHIP_REVIEW: m.nextStageMembership,
    SHARE_SUBSCRIPTION: m.nextStageShareSubscription,
    SHARE_PAYMENT: m.nextStageSharePayment,
    SHARE_ALLOTMENT: m.nextStageShareAllotment,
    MEMBERSHIP_ACTIVATION: m.nextStageActivation,
    FINANCIAL_SERVICES: m.nextStageServices,
    NONE: m.nextStageNone,
  };
  return map[code] ?? m.nextStageNone;
}

function stepTitle(copy: Labels, key: MemberLifecycleSnapshot['steps'][number]['key']) {
  const m = copy.memberOnboarding;
  const map: Record<MemberLifecycleSnapshot['steps'][number]['key'], string> = {
    registration: m.stepRegistration,
    kyc: m.stepKyc,
    membershipReview: m.stepMembershipReview,
    shareSubscription: m.stepShareSubscription,
    sharePayment: m.stepSharePayment,
    shareAllotment: m.stepShareAllotment,
    activation: m.stepActivation,
    services: m.stepServices,
  };
  return map[key];
}

function stepTone(status: string): UiTone {
  if (status === 'DONE') return 'success';
  if (status === 'CURRENT') return 'info';
  if (status === 'RETURNED') return 'warning';
  if (status === 'BLOCKED') return 'danger';
  return 'neutral';
}

function stepIcon(key: MemberLifecycleSnapshot['steps'][number]['key']): string {
  switch (key) {
    case 'registration': return 'how_to_reg';
    case 'kyc': return 'badge';
    case 'membershipReview': return 'gavel';
    case 'shareSubscription': return 'pie_chart';
    case 'sharePayment': return 'payments';
    case 'shareAllotment': return 'assignment_turned_in';
    case 'activation': return 'verified';
    case 'services': return 'account_balance';
  }
}

export default function MemberLifecyclePanel({
  lifecycle,
  copy,
  memberReference,
}: {
  lifecycle: MemberLifecycleSnapshot;
  copy: Labels;
  memberReference?: string | null;
}) {
  const m = copy.memberOnboarding;

  const steps: ChecklistStepItem[] = lifecycle.steps.map((step) => ({
    key: step.key,
    icon: stepIcon(step.key),
    title: stepTitle(copy, step.key),
    subtitle: step.status === 'SKIPPED'
      ? m.stepSkippedZeroShares
      : `${roleLabel(copy, step.responsibleRole)}`,
    status: step.status,
    statusLabel: step.status === 'SKIPPED'
      ? m.stepSkippedZeroShares
      : step.status === 'DONE'
        ? m.complete
        : step.status === 'RETURNED'
          ? copy.wp28StageReturned
          : step.status === 'BLOCKED'
            ? copy.wp28StageRejected
            : step.status === 'CURRENT'
              ? m.actionNeeded
              : m.incomplete,
    statusTone: stepTone(step.status),
  }));

  return (
    <PanelCard
      id="member-lifecycle-heading"
      variant="summary-cap"
      size="md"
      icon="verified_user"
      iconTone="primary"
      title={m.lifecycleTitle}
      className="member-lifecycle"
      headerAction={
        <div className="workspace-row-actions">
          <StatusBadge
            status={lifecycle.responsibleRole === 'COMPLETED' ? 'APPROVED' : 'PENDING'}
            label={`${m.responsibleRoleLabel}: ${roleLabel(copy, lifecycle.responsibleRole)}`}
            size="sm"
          />
          {memberReference && (
            <StatusBadge
              status="ACTIVE"
              tone="primary"
              label={`${copy.memberNumber}: ${memberReference}`}
              size="sm"
            />
          )}
        </div>
      }
    >
      <div className="nidhi-lifecycle-layout">
        <div className="nidhi-lifecycle-main">
          <dl className="nidhi-lifecycle-summary">
            <div className="nidhi-lifecycle-summary__item">
              <dt>{m.responsibleRoleLabel}</dt>
              <dd>{roleLabel(copy, lifecycle.responsibleRole)}</dd>
            </div>
            <div className="nidhi-lifecycle-summary__item">
              <dt>{m.pendingActionLabel}</dt>
              <dd>{actionCopy(copy, lifecycle.pendingActionCode)}</dd>
            </div>
            <div className="nidhi-lifecycle-summary__item">
              <dt>{m.nextStageLabel}</dt>
              <dd>{nextStageCopy(copy, lifecycle.nextStageCode)}</dd>
            </div>
          </dl>

          <ChecklistTimeline
            variant="lifecycle-track"
            size="md"
            steps={steps}
            ariaLabel={m.lifecycleTitle}
            listClassName="member-lifecycle-rail"
          />
        </div>

        <aside className="nidhi-lifecycle-aside" aria-hidden="true">
          <DashboardIllustration variant="kyc-checklist" size="lg" />
        </aside>
      </div>
    </PanelCard>
  );
}
