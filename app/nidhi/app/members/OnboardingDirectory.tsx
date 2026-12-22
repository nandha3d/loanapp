import Link from 'next/link';
import {
  ActionButton,
  ActionLink,
  DashboardIllustration,
  MetricStrip,
  PageHeader,
  PanelCard,
  TabLinkStrip,
  type MetricItem,
  type NavTabItem,
} from '@/components/nidhi/ui';
import type { listOnboarding, OnboardingAccess } from '@/lib/nidhi/membership/onboarding';
import { NIDHI_CUSTOMER_MEMBERS_PATH } from '@/lib/nidhi/edition';
import MemberDirectoryClient from './MemberDirectoryClient';
import { StartOnboardingButton } from './OnboardingActions';
import { membersHref, stageLabel, type Labels } from './onboardingUi';

type List = Awaited<ReturnType<typeof listOnboarding>>;

export default function OnboardingDirectory({
  copy,
  scope,
  branch,
  branchName,
  companyName,
  language,
  access,
  businessDate,
  data,
  tab,
  filter,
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
  businessDate: string;
  data: List;
  tab: string;
  filter: string;
  search: string;
  stage: string;
  introducerFor?: string;
}) {
  const m = copy.memberOnboarding;
  const scopeParams = [...new URLSearchParams(scope)];
  const nums = new Intl.NumberFormat(language);
  const isStart = tab === 'start';
  const isUnified = !isStart && tab !== 'review' && tab !== 'renewals';
  const activeNavTab = isUnified ? 'directory' : tab;
  const view: Record<string, string> = isStart ? { view: 'start' } : { tab: activeNavTab, ...(isUnified && filter ? { filter } : {}) };

  const tabs: NavTabItem[] = [
    { id: 'directory', label: m.directory, icon: 'groups', href: membersHref(scope, { tab: 'directory', q: search }), active: activeNavTab === 'directory' },
    ...(access === 'checker' ? [{ id: 'review', label: m.reviewQueue, icon: 'fact_check', href: membersHref(scope, { tab: 'review', q: search }), active: activeNavTab === 'review' }] : []),
    { id: 'renewals', label: m.renewals, icon: 'sync', href: membersHref(scope, { tab: 'renewals', q: search }), active: activeNavTab === 'renewals' },
  ];

  const stages = filter === 'members'
    ? ['approved', 'verification_pending', 'exited']
    : [
        'approved',
        'verification_pending',
        'exited',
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
      href: membersHref(scope, { tab: 'directory', filter: 'members' }),
    },
    {
      id: 'onboarding-applications',
      label: m.onboarding,
      value: nums.format(Number(data.metrics.applications)),
      icon: 'description',
      watermarkIcon: 'description',
      tone: 'success',
      href: membersHref(scope, { tab: 'directory', filter: 'applications' }),
    },
    {
      id: 'awaiting-kyc-review',
      label: m.kycReview,
      value: nums.format(Number(data.metrics.kyc)),
      icon: 'verified_user',
      watermarkIcon: 'schedule',
      tone: 'warning',
      href: access === 'checker'
        ? membersHref(scope, { tab: 'review' })
        : membersHref(scope, { tab: 'directory', filter: 'kyc_pending' }),
    },
    {
      id: 'action-needed',
      label: m.actionNeeded,
      value: nums.format(Number(data.metrics.action)),
      icon: 'check_circle',
      watermarkIcon: 'feedback',
      tone: 'info',
      href: membersHref(scope, { tab: 'directory', filter: 'applications' }),
    },
  ];

  const filterOptions: { key: string; label: string }[] = [
    { key: 'all', label: copy.memberFilterAll },
    { key: 'members', label: copy.memberFilterMembers },
    { key: 'applications', label: copy.memberFilterApplications },
    { key: 'kyc_pending', label: copy.memberFilterKycPending },
  ];

  const headerSubtitle = isStart
    ? m.trainingOnly
    : [m.directory, companyName, branchName ?? branch].filter(Boolean).join(' · ');

  const panelTitle = isStart
    ? m.find
    : activeNavTab === 'review'
      ? m.reviewQueue
      : introducerFor
        ? m.introducer
        : tabs.find((item) => item.active)?.label ?? m.directory;

  const serializableRows = data.rows.map((row) => ({
    id: row.id,
    caseRef: row.caseRef,
    personName: row.personName,
    stage: row.stage,
    kind: row.kind,
    customerCode: row.customer?.customerCode ?? null,
    owner: row.owner,
    updatedAtIso: row.updatedAt.toISOString(),
    responsibleRole: row.responsibleRole,
  }));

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
            ) : access === 'checker' && activeNavTab !== 'review' ? (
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
        {isUnified && !introducerFor && (
          <div className="nidhi-member-filter-bar">
            <div className="nidhi-p4-filter-pills" role="group" aria-label={copy.customerNavMembers}>
              {filterOptions.map((opt) => {
                const isActive = (filter || 'all') === opt.key;
                return (
                  <Link
                    key={opt.key}
                    href={membersHref(scope, { tab: 'directory', filter: opt.key, q: search })}
                    className={`nidhi-p4-filter-pill${isActive ? ' is-active' : ''}`}
                    aria-current={isActive ? 'true' : undefined}
                  >
                    {opt.label}
                  </Link>
                );
              })}
            </div>
          </div>
        )}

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

          {!isStart && !introducerFor && filter !== 'kyc_pending' && (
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

        <MemberDirectoryClient
          copy={copy}
          scope={scope}
          branch={branch}
          language={language}
          access={access}
          businessDate={businessDate}
          tab={activeNavTab}
          introducerFor={introducerFor}
          candidates={data.candidates}
          members={data.members}
          rows={serializableRows}
        />
      </PanelCard>

      {isStart && (
        <div>
          <ActionLink href={membersHref(scope, { tab: 'directory', filter: 'applications' })} variant="outline-pill" size="sm" icon="arrow_back">
            {m.onboarding}
          </ActionLink>
        </div>
      )}
    </div>
  );
}
