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
  return (
    <section className="card workspace-panel member-lifecycle" aria-labelledby="member-lifecycle-heading">
      <div className="member-row-heading">
        <h2 id="member-lifecycle-heading">{m.lifecycleTitle}</h2>
        <div className="workspace-row-actions">
          <span className="badge badge-pending">
            {m.responsibleRoleLabel}: {roleLabel(copy, lifecycle.responsibleRole)}
          </span>
          {memberReference && (
            <span className="badge badge-approved">
              {copy.memberNumber}: {memberReference}
            </span>
          )}
        </div>
      </div>

      <dl className="workspace-kv-list">
        <div>
          <dt>{m.responsibleRoleLabel}</dt>
          <dd>{roleLabel(copy, lifecycle.responsibleRole)}</dd>
        </div>
        <div>
          <dt>{m.pendingActionLabel}</dt>
          <dd>{actionCopy(copy, lifecycle.pendingActionCode)}</dd>
        </div>
        <div>
          <dt>{m.nextStageLabel}</dt>
          <dd>{nextStageCopy(copy, lifecycle.nextStageCode)}</dd>
        </div>
      </dl>

      <ol className="member-lifecycle-rail" aria-label={m.lifecycleTitle}>
        {lifecycle.steps.map((step, index) => (
          <li key={step.key} data-status={step.status} className="member-lifecycle-step">
            <span className="member-lifecycle-marker" aria-hidden="true">
              {step.status === 'DONE' ? '✓' : step.status === 'SKIPPED' ? '—' : step.status === 'CURRENT' ? '●' : index + 1}
            </span>
            <div className="member-lifecycle-copy">
              <strong>{stepTitle(copy, step.key)}</strong>
              <small>
                {step.status === 'SKIPPED'
                  ? m.stepSkippedZeroShares
                  : step.status === 'DONE'
                    ? m.complete
                    : step.status === 'RETURNED'
                      ? copy.wp28StageReturned
                      : step.status === 'BLOCKED'
                        ? copy.wp28StageRejected
                        : `${step.status === 'CURRENT' ? m.actionNeeded : m.incomplete} · ${roleLabel(copy, step.responsibleRole)}`}
              </small>
            </div>
          </li>
        ))}
      </ol>
      {lifecycle.shareBreakdown && (
        <dl className="workspace-kv-list">
          <div>
            <dt>{m.admissionShares}</dt>
            <dd>{lifecycle.shareBreakdown.admissionSharesRequired} {m.sharesCountSuffix}</dd>
          </div>
          <div>
            <dt>{m.additionalPurchasedSharesLabel}</dt>
            <dd>
              {lifecycle.shareBreakdown.additionalAllottedShares} {m.sharesCountSuffix} ({lifecycle.shareBreakdown.additionalShareAppsCount})
            </dd>
          </div>
          <div>
            <dt>{m.existingHoldings}</dt>
            <dd>{lifecycle.shareBreakdown.totalQualifyingShares} {m.sharesCountSuffix}</dd>
          </div>
        </dl>
      )}
    </section>
  );
}
