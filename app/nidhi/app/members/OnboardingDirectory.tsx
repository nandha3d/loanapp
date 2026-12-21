import {
  ActionButton,
  ActionLink,
  DashboardIllustration,
  EmptyState,
  MetricStrip,
  PageHeader,
  PanelCard,
  RecordList,
  TabLinkStrip,
  type MetricItem,
  type NavTabItem,
  type RecordListBadge,
  type RecordListItem,
  type UiTone,
} from '@/components/nidhi/ui';
import type { listOnboarding, OnboardingAccess } from '@/lib/nidhi/membership/onboarding';
import { NIDHI_CUSTOMER_MEMBERS_PATH } from '@/lib/nidhi/edition';
import { StartOnboardingButton } from './OnboardingActions';
import { membersHref, stageLabel, type Labels } from './onboardingUi';

type List = Awaited<ReturnType<typeof listOnboarding>>;

function stageTone(stage: string): UiTone {
  switch (stage) {
    case 'ADMITTED':
    case 'approved':
    case 'KYC_COMPLETE':
      return 'success';
    case 'REJECTED':
    case 'DUPLICATE_REVIEW_REQUIRED':
    case 'exited':
      return 'danger';
    case 'RETURNED':
    case 'KYC_REVIEW_REQUIRED':
    case 'MEMBERSHIP_REVIEW_REQUIRED':
    case 'verification_pending':
      return 'warning';
    case 'DRAFT':
      return 'neutral';
    default:
      return 'info';
  }
}

export default function OnboardingDirectory({
  copy,
  scope,
  branch,
  branchName,
  companyName,
  language,
  access,
  data,
  tab,
  search,
  stage,
  introducerFor,
}: {
  copy: Labels;
  scope: string;
  branch: string;
  branchName?: string;
  companyName?: string;
  language: string;
  access: OnboardingAccess;
  data: List;
  tab: string;
  search: string;
  stage: string;
  introducerFor?: string;
}) {
  const m = copy.memberOnboarding;
  const scopeParams = [...new URLSearchParams(scope)];
  const nums = new Intl.NumberFormat(language);
  const dates = new Intl.DateTimeFormat(language, { dateStyle: 'medium' });
  const isStart = tab === 'start';
  const isRoster = ['directory', 'nominees', 'exit'].includes(tab);
  const view: Record<string, string> = isStart ? { view: 'start' } : { tab };

  const tabs: NavTabItem[] = [
    { id: 'directory', label: m.directory, icon: 'groups', href: membersHref(scope, { tab: 'directory', q: search }), active: tab === 'directory' },
    { id: 'cases', label: m.onboarding, icon: 'description', href: membersHref(scope, { tab: 'cases', q: search }), active: tab === 'cases' },
    ...(access === 'checker' ? [{ id: 'review', label: m.reviewQueue, icon: 'fact_check', href: membersHref(scope, { tab: 'review', q: search }), active: tab === 'review' }] : []),
    { id: 'renewals', label: m.renewals, icon: 'sync', href: membersHref(scope, { tab: 'renewals', q: search }), active: tab === 'renewals' },
    { id: 'nominees', label: copy.customerNomineesTitle, icon: 'family_restroom', href: membersHref(scope, { tab: 'nominees', q: search }), active: tab === 'nominees' },
    { id: 'exit', label: copy.customerMemberExitTitle, icon: 'logout', href: membersHref(scope, { tab: 'exit', q: search }), active: tab === 'exit' },
  ];

  const stages = isRoster
    ? ['approved', 'verification_pending', 'exited']
    : [
        'DRAFT',
        'DUPLICATE_REVIEW_REQUIRED',
        'KYC_REVIEW_REQUIRED',
        'RETURNED',
        'KYC_COMPLETE',
        'MEMBERSHIP_REVIEW_REQUIRED',
        'SHARE_SUBSCRIPTION_PENDING',
        'SHARE_PAYMENT_PENDING',
        'SHARE_ALLOTMENT_PENDING',
        'ACTIVATION_PENDING',
        'ADMITTED',
        'REJECTED',
      ];

  const metrics: MetricItem[] = [
    {
      id: 'active-members',
      label: copy.members,
      value: nums.format(Number(data.metrics.active)),
      icon: 'groups',
      watermarkIcon: 'groups',
      tone: 'primary',
    },
    {
      id: 'onboarding-applications',
      label: m.onboarding,
      value: nums.format(Number(data.metrics.applications)),
      icon: 'description',
      watermarkIcon: 'description',
      tone: 'success',
    },
    {
      id: 'awaiting-kyc-review',
      label: m.kycReview,
      value: nums.format(Number(data.metrics.kyc)),
      icon: 'verified_user',
      watermarkIcon: 'schedule',
      tone: 'warning',
    },
    {
      id: 'action-needed',
      label: m.actionNeeded,
      value: nums.format(Number(data.metrics.action)),
      icon: 'check_circle',
      watermarkIcon: 'feedback',
      tone: 'info',
    },
  ];

  const recordItems: RecordListItem[] = [
    ...data.candidates.map((person): RecordListItem => ({
      id: `cand-${person.id}`,
      title: person.name,
      subtitle: person.customerCode,
      avatarIcon: 'person',
      avatarTone: 'info',
      actions: person.nidhiMembership ? (
        <ActionLink
          href={membersHref(scope, { view: 'profile', memberId: person.nidhiMembership.id })}
          variant="outline-pill"
          size="sm"
          icon="visibility"
        >
          {person.nidhiMembership.memberNumber}
        </ActionLink>
      ) : (
        <StartOnboardingButton
          scope={scope}
          branch={branch}
          copy={copy}
          customerId={person.id}
          className="nidhi-action nidhi-action--outline-pill nidhi-action--sm"
        >
          {m.resume}
        </StartOnboardingButton>
      ),
    })),
    ...data.members.map((member): RecordListItem => ({
      id: `mem-${member.id}`,
      title: member.customer.name,
      subtitle: `${member.memberNumber} · ${member.customer.customerCode}`,
      avatarIcon: 'person',
      avatarTone: stageTone(member.membershipStatus),
      badges: [
        {
          status: member.membershipStatus,
          label: stageLabel(copy, member.membershipStatus),
          tone: stageTone(member.membershipStatus),
        },
      ],
      actions: introducerFor ? (
        <ActionLink
          href={membersHref(scope, { view: 'case', caseId: introducerFor, step: 'membership', introducer: member.id })}
          variant="outline-pill"
          size="sm"
          icon="person_add"
        >
          {m.introducer}
        </ActionLink>
      ) : (
        <>
          <ActionLink
            href={membersHref(scope, { view: ['nominees', 'exit'].includes(tab) ? tab : 'profile', memberId: member.id })}
            variant="outline-pill"
            size="sm"
            icon="visibility"
          >
            {copy.customerViewDetailBtn}
          </ActionLink>
          {tab === 'directory' && (
            <ActionLink
              href={membersHref(scope, { view: 'profile', memberId: member.id, memberTab: 'kyc' })}
              variant="outline-pill"
              size="sm"
              icon="badge"
            >
              {copy.dep.kycLabel}
            </ActionLink>
          )}
        </>
      ),
    })),
    ...data.rows.map((row): RecordListItem => {
      const roleLabel = row.responsibleRole === 'MAKER'
        ? m.roleMaker
        : row.responsibleRole === 'CHECKER'
          ? m.roleChecker
          : m.roleCompleted;
      const roleTone: UiTone = row.responsibleRole === 'COMPLETED' ? 'success' : 'primary';
      const badges: RecordListBadge[] = [
        {
          status: row.stage,
          label: stageLabel(copy, row.stage),
          tone: stageTone(row.stage),
        },
        {
          status: row.responsibleRole,
          label: roleLabel,
          tone: roleTone,
        },
      ];
      const actionLabel = row.stage === 'RETURNED' && access === 'maker'
        ? m.reopen
        : row.stage === 'DRAFT'
          ? m.resume
          : m.open;
      const isCheckerStage = [
        'DUPLICATE_REVIEW_REQUIRED',
        'KYC_REVIEW_REQUIRED',
        'MEMBERSHIP_REVIEW_REQUIRED',
        'SHARE_SUBSCRIPTION_PENDING',
        'SHARE_PAYMENT_PENDING',
        'SHARE_ALLOTMENT_PENDING',
        'ACTIVATION_PENDING',
      ].includes(row.stage);

      return {
        id: `row-${row.id}`,
        title: row.personName || row.caseRef,
        subtitle: `${row.caseRef}${row.customer?.customerCode ? ` · ${row.customer.customerCode}` : ''}`,
        meta: `${row.owner ? `${row.owner} · ` : ''}${dates.format(row.updatedAt)}`,
        avatarIcon: 'assignment_ind',
        avatarTone: stageTone(row.stage),
        badges,
        actions: (
          <ActionLink
            href={membersHref(scope, {
              view: access === 'checker' && (tab === 'review' || isCheckerStage) ? 'review' : 'case',
              caseId: row.id,
              tab,
              q: search,
            })}
            variant="outline-pill"
            size="sm"
            icon="open_in_new"
          >
            {actionLabel}
          </ActionLink>
        ),
      };
    }),
  ];

  const headerSubtitle = isStart
    ? m.trainingOnly
    : [m.directory, companyName, branchName ?? branch].filter(Boolean).join(' · ');

  const panelTitle = isStart
    ? m.find
    : tab === 'review'
      ? m.reviewQueue
      : introducerFor
        ? m.introducer
        : tabs.find((item) => item.active)?.label ?? m.directory;

  return (
    <div className="workspace-stack">
      {(isStart || introducerFor) ? (
        <PageHeader
          variant="banner"
          size="md"
          title={isStart ? m.add : copy.customerNavMembers}
          subtitle={headerSubtitle}
          illustration={<DashboardIllustration variant="vault-shield" size="sm" />}
          actions={isStart && access === 'maker' ? (
            <StartOnboardingButton
              scope={scope}
              branch={branch}
              copy={copy}
              icon="person_add"
              className="nidhi-action nidhi-action--primary-pill nidhi-action--md"
            >
              {m.start}
            </StartOnboardingButton>
          ) : undefined}
        />
      ) : (
        <h1 className="sr-only">{copy.customerNavMembers}</h1>
      )}

      {!isStart && !introducerFor && (
        <>
          <MetricStrip variant="wave-compact" size="md" items={metrics} ariaLabel={copy.customerNavMembers} />
          <TabLinkStrip
            ariaLabel={copy.customerNavMembers}
            variant="pill-bar"
            size="md"
            tabs={access ? tabs : tabs.slice(0, 1)}
            actions={access === 'maker' ? (
              <StartOnboardingButton
                scope={scope}
                branch={branch}
                copy={copy}
                icon="person_add"
                className="nidhi-action nidhi-tab-cta nidhi-action--sm"
              >
                {m.add}
              </StartOnboardingButton>
            ) : access === 'checker' && tab !== 'review' ? (
              <ActionLink
                href={membersHref(scope, { tab: 'review' })}
                variant="outline-pill"
                size="sm"
                icon="fact_check"
                className="nidhi-tab-cta"
              >
                {m.reviewQueue}
              </ActionLink>
            ) : undefined}
          />
        </>
      )}

      <PanelCard
        id="members-directory-panel"
        variant="elevated"
        size="md"
        icon="groups"
        iconTone="primary"
        title={panelTitle}
        footer={data.next ? (
          <div className="nidhi-row-between">
            <ActionLink
              href={membersHref(scope, { ...view, q: search, stage, cursor: data.next, introducerFor: introducerFor ?? '' })}
              variant="outline-pill"
              size="sm"
              trailingIcon="arrow_forward"
            >
              {m.more}
            </ActionLink>
          </div>
        ) : undefined}
      >
        <form action={NIDHI_CUSTOMER_MEMBERS_PATH} className="nidhi-search-toolbar">
          {[...scopeParams, ...Object.entries(view)].map(([key, value]) => (
            <input key={key} type="hidden" name={key} value={value} />
          ))}
          {introducerFor && <input type="hidden" name="introducerFor" value={introducerFor} />}

          <div className="nidhi-search-toolbar__input-wrap">
            <label className="nidhi-search-toolbar__label">
              <span>{m.search}</span>
              <span className="material-icons-outlined" aria-hidden="true">search</span>
              <input
                className="form-control"
                name="q"
                defaultValue={search}
                placeholder={m.search}
              />
            </label>
          </div>

          {!isStart && !introducerFor && (
            <div className="nidhi-search-toolbar__select">
              <label className="nidhi-search-toolbar__label">
                <span>{copy.statusLabel}</span>
                <select name="stage" className="form-control" defaultValue={stage}>
                  <option value="">{copy.customerAllTypes}</option>
                  {stages.map((key) => (
                    <option key={key} value={key}>{stageLabel(copy, key)}</option>
                  ))}
                </select>
              </label>
            </div>
          )}

          <ActionButton type="submit" variant="outline-pill" size="md" icon="search">
            {copy.search}
          </ActionButton>
        </form>

        {recordItems.length === 0 ? (
          <EmptyState icon="groups" title={m.empty} />
        ) : (
          <RecordList
            variant="directory-cards"
            size="md"
            listClassName="member-records"
            items={recordItems}
          />
        )}
      </PanelCard>

      {isStart && (
        <div>
          <ActionLink href={membersHref(scope, { tab: 'cases' })} variant="outline-pill" size="sm" icon="arrow_back">
            {m.onboarding}
          </ActionLink>
        </div>
      )}
    </div>
  );
}
