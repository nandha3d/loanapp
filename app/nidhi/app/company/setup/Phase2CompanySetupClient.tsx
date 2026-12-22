'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState, useSyncExternalStore, type FormEvent } from 'react';
import {
  ActionButton,
  ActionLink,
  DashboardIllustration,
  DataTable,
  InlineNotice,
  ModalDialog,
  PageHeader,
  PanelCard,
  ProgressCircle,
  SetupStepBoard,
  StatusBadge,
  StepTimeline,
  type DataColumn,
  type SetupStepBoardItem,
  type SetupStepState,
  type StepTimelineItem,
} from '@/components/nidhi/ui';
import {
  NIDHI_CUSTOMER_COMPANY_SETUP_PATH,
  NIDHI_CUSTOMER_PHASE2_API_PATH,
} from '@/lib/nidhi/edition';
import type { Phase2Copy, Phase2OverviewData, Phase2PostFn } from './phase2Types';
import Phase2Section05BranchesStaff from './Phase2Section05BranchesStaff';
import Phase2Section06BankAccounting from './Phase2Section06BankAccounting';
import Phase2Section07MembershipShares from './Phase2Section07MembershipShares';

type Phase2Tab = 'overview' | 'tasks' | 'sec05' | 'sec06' | 'sec07';
type Phase2WizardStep = 'sec05' | 'sec06' | 'sec07' | 'tasks';

const WIZARD_STEPS: readonly Phase2WizardStep[] = ['sec05', 'sec06', 'sec07', 'tasks'];

function normalizeTab(raw?: string | null): Phase2Tab {
  if (raw === 'tasks' || raw === 'sec05' || raw === 'sec06' || raw === 'sec07') return raw;
  return 'overview';
}

function defaultScreenForTab(tab: Phase2Tab): string {
  switch (tab) {
    case 'overview': return 'P2-S01';
    case 'tasks': return 'P2-S02';
    case 'sec05': return 'P2-S03';
    case 'sec06': return 'P2-S08';
    case 'sec07': return 'P2-S14';
  }
}

function stepIcon(step: Phase2WizardStep): string {
  switch (step) {
    case 'sec05': return 'account_tree';
    case 'sec06': return 'account_balance';
    case 'sec07': return 'card_membership';
    case 'tasks': return 'fact_check';
  }
}

function statusTone(status: string): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  const s = status.toUpperCase();
  if (s === 'READY' || s === 'PASS' || s === 'EFFECTIVE' || s === 'APPROVED' || s === 'COMPLIANT') return 'success';
  if (s === 'HELD' || s === 'FAIL' || s === 'REJECTED' || s === 'NOT_AUTHORIZED') return 'danger';
  if (s === 'AWAITING_REVIEW' || s === 'SUBMITTED' || s === 'PENDING') return 'info';
  return 'warning';
}

function isReadyStatus(status: string): boolean {
  const s = status.toUpperCase();
  return s === 'READY' || s === 'PASS' || s === 'EFFECTIVE' || s === 'APPROVED' || s === 'READY_FOR_NEXT_PHASE';
}

export default function Phase2CompanySetupClient({
  copy,
  activeBranchId,
  scopeQuery,
  initialData,
  initialTab,
  initialScreen,
}: {
  copy: Phase2Copy;
  activeBranchId: string;
  scopeQuery: string;
  initialData: Phase2OverviewData;
  initialTab?: string | null;
  initialScreen?: string | null;
}) {
  const router = useRouter();
  const [data, setData] = useState<Phase2OverviewData>(initialData);
  const startTab = normalizeTab(initialTab);
  const startScreen = initialScreen?.trim() || defaultScreenForTab(startTab);
  const urlKey = `${startTab}|${startScreen}`;
  const [lastUrlKey, setLastUrlKey] = useState<string>(urlKey);
  const [activeTab, setActiveTab] = useState<Phase2Tab>(startTab);
  const [activeScreen, setActiveScreen] = useState<string>(startScreen);
  const [wizardOpen, setWizardOpen] = useState<boolean>(startTab !== 'overview');
  if (urlKey !== lastUrlKey) {
    setLastUrlKey(urlKey);
    setActiveTab(startTab);
    setActiveScreen(startScreen);
    setWizardOpen(startTab !== 'overview');
  }
  const [asOfInput, setAsOfInput] = useState<string>(initialData.businessDateIso);
  const [taskFilter, setTaskFilter] = useState<'ALL' | 'AWAITING_REVIEW' | 'RETURNED' | 'APPROVED_FUTURE' | 'EFFECTIVE' | 'HISTORY'>('ALL');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const hydrated = useSyncExternalStore(() => () => {}, () => true, () => false);
  const { actor, readiness, tasks, phase1Ref } = data;

  const cleanScope = scopeQuery ? scopeQuery.replace(/^\?/, '') : '';
  const buildHref = (path: string, extra?: Record<string, string>) => {
    const params = new URLSearchParams(cleanScope);
    if (extra) {
      for (const [k, v] of Object.entries(extra)) params.set(k, v);
    }
    const qs = params.toString();
    return qs ? `${path}?${qs}` : path;
  };

  function switchTab(tab: Phase2Tab, screenId?: string, openPopup = true) {
    const nextScreen = screenId ?? defaultScreenForTab(tab);
    setActiveTab(tab);
    setActiveScreen(nextScreen);
    if (tab === 'overview') {
      setWizardOpen(false);
    } else if (openPopup) {
      setWizardOpen(true);
    }
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('phase', '2');
      url.searchParams.set('tab', tab);
      url.searchParams.set('screen', nextScreen);
      window.history.replaceState(null, '', url.pathname + url.search);
    }
  }

  function closeWizardToOverview() {
    setWizardOpen(false);
    setActiveTab('overview');
    setActiveScreen('P2-S01');
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('phase', '2');
      url.searchParams.set('tab', 'overview');
      url.searchParams.set('screen', 'P2-S01');
      window.history.replaceState(null, '', url.pathname + url.search);
    }
  }

  async function reloadOverview(targetAsOf?: string) {
    const query = new URLSearchParams({ asOfDate: targetAsOf ?? asOfInput });
    const res = await fetch(`${NIDHI_CUSTOMER_PHASE2_API_PATH}?${query.toString()}`, {
      cache: 'no-store',
      headers: { 'x-branch-id': activeBranchId },
    });
    const body = (await res.json().catch(() => null)) as { data?: Phase2OverviewData | null; error?: string | null } | null;
    if (res.ok && !body?.error && body?.data) setData(body.data);
  }

  const postPhase2: Phase2PostFn = async (payload, onSuccess) => {
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await fetch(NIDHI_CUSTOMER_PHASE2_API_PATH, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-branch-id': activeBranchId },
        body: JSON.stringify(payload),
      });
      const body = (await res.json().catch(() => null)) as { data?: unknown; error?: string | null } | null;
      if (!res.ok || body?.error) {
        setErrorMsg(body?.error ?? 'NIDHI_PHASE2_ACTION_FAILED');
        return;
      }
      await reloadOverview();
      onSuccess?.(body?.data);
      setStatusMsg(copy.ph2ActionSavedMsg);
      router.refresh();
    } catch {
      setErrorMsg('NIDHI_NETWORK_ERROR');
    } finally {
      setBusy(false);
    }
  };

  const pendingTaskCount = tasks.filter((t) => t.status === 'AWAITING_REVIEW').length;
  const filteredTasks = useMemo(() => {
    if (taskFilter === 'ALL') return tasks;
    return tasks.filter((t) => t.status === taskFilter);
  }, [tasks, taskFilter]);

  const sec05Done = isReadyStatus(readiness.section05Status);
  const sec06Done = isReadyStatus(readiness.section06Status);
  const sec07Done = isReadyStatus(readiness.section07Status);
  const doneCount = [sec05Done, sec06Done, sec07Done].filter(Boolean).length;
  const progressPct = Math.round((doneCount / 3) * 100);

  const firstActionable: Phase2WizardStep = !sec05Done ? 'sec05' : !sec06Done ? 'sec06' : !sec07Done ? 'sec07' : 'tasks';
  const currentWizardTab: Phase2WizardStep = activeTab === 'overview' ? firstActionable : activeTab;
  const currentWizardIndex = WIZARD_STEPS.indexOf(currentWizardTab);

  function stepLabel(step: Phase2WizardStep): string {
    switch (step) {
      case 'sec05': return copy.ph2TabSec05;
      case 'sec06': return copy.ph2TabSec06;
      case 'sec07': return copy.ph2TabSec07;
      case 'tasks': return `${copy.ph2TabTasks} (${pendingTaskCount})`;
    }
  }

  function stepSrPrefix(step: Phase2WizardStep): string {
    switch (step) {
      case 'sec05': return 'P2-S03';
      case 'sec06': return 'P2-S08';
      case 'sec07': return 'P2-S14';
      case 'tasks': return 'P2-S02';
    }
  }

  const timelineSteps: StepTimelineItem[] = WIZARD_STEPS.map((id) => {
    const done =
      id === 'sec05' ? sec05Done : id === 'sec06' ? sec06Done : id === 'sec07' ? sec07Done : doneCount === 3 && pendingTaskCount === 0;
    const isFail =
      id === 'sec05'
        ? readiness.section05Status === 'HELD'
        : id === 'sec06'
          ? readiness.section06Status === 'HELD'
          : id === 'sec07'
            ? readiness.section07Status === 'HELD'
            : false;
    const isActive = activeTab === 'overview' ? id === firstActionable : activeTab === id;
    const state = done ? 'done' : isFail ? 'attention' : isActive ? 'active' : 'pending';

    return {
      id,
      label: stepLabel(id),
      icon: stepIcon(id),
      srOnlyPrefix: stepSrPrefix(id),
      status: state,
      done,
      active: isActive,
      testId: `phase2-tab-${id}`,
      onSelect: () => switchTab(id),
    };
  });

  const boardItems: SetupStepBoardItem[] = [
    {
      id: 'sec05',
      stepNumber: 1,
      icon: stepIcon('sec05'),
      iconTone: sec05Done ? 'success' : 'primary',
      title: copy.ph2Sec05Title,
      description: `${copy.ph2RegOfficeStatusLabel}: ${readiness.registeredOfficeReady ? 'Verified & Active' : 'Pending Designation'} · ${copy.ph2OptionalBranchesLabel}: Active ${readiness.optionalBranchesSummary.active} · Planned ${readiness.optionalBranchesSummary.planned} · Held ${readiness.optionalBranchesSummary.held}`,
      meta: (
        <div className="nidhi-setup-meta-row">
          <StatusBadge status={readiness.section05Status} tone={statusTone(readiness.section05Status)} size="sm" />
          <StatusBadge status={readiness.registeredOfficeReady ? 'REG_OFFICE_OK' : 'REG_OFFICE_PENDING'} tone={readiness.registeredOfficeReady ? 'success' : 'warning'} size="sm" />
        </div>
      ),
      state: (sec05Done ? 'done' : firstActionable === 'sec05' ? 'active' : 'pending') as SetupStepState,
      statusLabel: sec05Done ? copy.ph1StateCompleted : copy.ph1StateUpNext,
      actionLabel: sec05Done ? copy.ph1StateViewDetails : copy.ph1StateConfigureNow,
      actionIcon: 'account_tree',
      testId: 'phase2-card-sec05',
      onAction: () => switchTab('sec05', 'P2-S03'),
    },
    {
      id: 'sec06',
      stepNumber: 2,
      icon: stepIcon('sec06'),
      iconTone: sec06Done ? 'success' : 'primary',
      title: copy.ph2Sec06Title,
      description: `${copy.ph2BankChannelStatusLabel}: ${readiness.section06BankChannelReady ? 'Verified & Reconciled' : 'Requires House Bank / COA / Opening / Period'}`,
      meta: (
        <div className="nidhi-setup-meta-row">
          <StatusBadge status={readiness.section06Status} tone={statusTone(readiness.section06Status)} size="sm" />
          <StatusBadge status={readiness.section06BankChannelReady ? 'BANK_READY' : 'BANK_HELD'} tone={readiness.section06BankChannelReady ? 'success' : 'warning'} size="sm" />
          <StatusBadge status={readiness.section06CashChannelReady ? 'CASH_READY' : 'CASH_HELD'} tone={readiness.section06CashChannelReady ? 'success' : 'warning'} size="sm" />
        </div>
      ),
      state: (sec06Done ? 'done' : firstActionable === 'sec06' ? 'active' : 'pending') as SetupStepState,
      statusLabel: sec06Done ? copy.ph1StateCompleted : copy.ph1StateUpNext,
      actionLabel: sec06Done ? copy.ph1StateViewDetails : copy.ph1StateConfigureNow,
      actionIcon: 'account_balance',
      testId: 'phase2-card-sec06',
      onAction: () => switchTab('sec06', 'P2-S08'),
    },
    {
      id: 'sec07',
      stepNumber: 3,
      icon: stepIcon('sec07'),
      iconTone: sec07Done ? 'success' : 'primary',
      title: copy.ph2Sec07Title,
      description: `${copy.ph2SharePolicyStatusLabel}: ${readiness.section07PolicyReady ? 'Effective Version Published' : 'Requires Checker-Approved Terms'}`,
      meta: (
        <div className="nidhi-setup-meta-row">
          <StatusBadge status={readiness.section07Status} tone={statusTone(readiness.section07Status)} size="sm" />
        </div>
      ),
      state: (sec07Done ? 'done' : firstActionable === 'sec07' ? 'active' : 'pending') as SetupStepState,
      statusLabel: sec07Done ? copy.ph1StateCompleted : copy.ph1StateUpNext,
      actionLabel: sec07Done ? copy.ph1StateViewDetails : copy.ph1StateConfigureNow,
      actionIcon: 'card_membership',
      testId: 'phase2-card-sec07',
      onAction: () => switchTab('sec07', 'P2-S14'),
    },
    {
      id: 'tasks',
      stepNumber: 4,
      icon: stepIcon('tasks'),
      iconTone: pendingTaskCount > 0 ? 'info' : 'neutral',
      title: copy.ph2TabTasks,
      description: `${pendingTaskCount} awaiting review · ${tasks.length} total tasks`,
      meta: (
        <div className="nidhi-setup-meta-row">
          <span className="badge badge-info">{`${pendingTaskCount} Pending`}</span>
          <span className="badge badge-neutral">{`${tasks.length} Total`}</span>
        </div>
      ),
      state: (doneCount === 3 && pendingTaskCount === 0 ? 'done' : firstActionable === 'tasks' ? 'active' : 'pending') as SetupStepState,
      statusLabel: pendingTaskCount > 0 ? copy.ph1StateReviewNow : copy.ph1StateUpNext,
      actionLabel: copy.ph1StateViewDetails,
      actionIcon: 'fact_check',
      testId: 'phase2-card-tasks',
      onAction: () => switchTab('tasks', 'P2-S02'),
    },
  ];

  const taskColumns: DataColumn<(typeof tasks)[number]>[] = [
    { key: 'title', label: 'Item & Revision', render: (t) => <div><strong>{t.title}</strong><div className="ph1-muted-sm">{t.summary}</div></div> },
    { key: 'sec', label: 'Section', render: (t) => `${t.section === '05' ? copy.ph2TabSec05 : t.section === '06' ? copy.ph2TabSec06 : copy.ph2TabSec07}` },
    { key: 'eff', label: 'Effective', render: (t) => t.effectiveAt ?? '-' },
    { key: 'st', label: 'Status', render: (t) => <StatusBadge status={t.status} /> },
    {
      key: 'act',
      label: 'Open',
      render: (t) => (
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => switchTab(t.section === '05' ? 'sec05' : t.section === '06' ? 'sec06' : 'sec07', t.screenId)}
        >
          <span className="sr-only">{`${t.screenId} `}</span>
          {copy.ph1OpenActionBtn}
        </button>
      ),
    },
  ];

  async function handleAsOfApply(e: FormEvent) {
    e.preventDefault();
    await reloadOverview(asOfInput);
  }

  function renderSummarySidebar(inModal: boolean) {
    return (
      <PanelCard
        variant="summary-cap"
        size="md"
        icon="verified"
        title={copy.ph1SummaryTitle}
        subtitle={`${doneCount} ${copy.ph1SummaryOfLabel} 3 ${copy.ph1SummaryStepsDoneSuffix}`}
      >
        <div className="nidhi-onboarding-sidebar-card">
          <div className="nidhi-onboarding-sidebar-card__hero">
            <ProgressCircle
              value={progressPct}
              label={`${doneCount} ${copy.ph1SummaryOfLabel} 3`}
              sublabel={copy.ph1SummaryStepsDoneSuffix}
              size="lg"
              tone="primary"
            />
          </div>

          <ul className="nidhi-setup-checklist">
            {WIZARD_STEPS.map((id) => {
              const isDone = id === 'sec05' ? sec05Done : id === 'sec06' ? sec06Done : id === 'sec07' ? sec07Done : doneCount === 3 && pendingTaskCount === 0;
              const isActive = activeTab === id || (activeTab === 'overview' && id === firstActionable);
              return (
                <li key={id}>
                  <button
                    type="button"
                    className={`nidhi-setup-checklist__btn ${isDone ? 'is-done' : ''} ${isActive ? 'is-active' : ''}`.trim()}
                    onClick={() => switchTab(id)}
                  >
                    <span className="material-icons-outlined" aria-hidden="true">
                      {isDone ? 'check_circle' : isActive ? 'radio_button_checked' : 'radio_button_unchecked'}
                    </span>
                    <span>{stepLabel(id)}</span>
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="nidhi-onboarding-help-box">
            <div className="nidhi-onboarding-help-box__head">
              <span className="material-icons-outlined" aria-hidden="true">support_agent</span>
              <span>{copy.ph1NeedHelpTitle}</span>
            </div>
            <p>{copy.ph1NeedHelpBody}</p>
            <ActionButton
              type="button"
              variant="outline-pill"
              size="sm"
              icon={inModal ? 'close' : 'auto_awesome'}
              onClick={() => (inModal ? closeWizardToOverview() : switchTab(firstActionable))}
            >
              {inModal ? copy.ph1CloseWizardBtn : copy.ph1OpenWizardBtn}
            </ActionButton>
          </div>
        </div>
      </PanelCard>
    );
  }

  function renderActiveSectionBody(tab: Phase2WizardStep) {
    if (tab === 'tasks') {
      return (
        <section className="card workspace-panel" data-testid="screen-p2-s02">
          <div className="card-header">
            <h3>{copy.ph2TabTasks}</h3>
            <div className="ph1-subtabs" role="tablist">
              {(['ALL', 'AWAITING_REVIEW', 'RETURNED', 'APPROVED_FUTURE', 'EFFECTIVE', 'HISTORY'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  role="tab"
                  aria-selected={taskFilter === f}
                  className={`ph1-subtab ${taskFilter === f ? 'is-active' : ''}`}
                  onClick={() => setTaskFilter(f)}
                >
                  {f} ({f === 'ALL' ? tasks.length : tasks.filter((t) => t.status === f).length})
                </button>
              ))}
            </div>
          </div>
          <DataTable copy={copy} columns={taskColumns} rows={filteredTasks} rowKey={(t) => t.id} emptyTitle="No tasks" emptyDescription="Tasks appear automatically as proposals are submitted." />
        </section>
      );
    }
    if (tab === 'sec05') {
      return <Phase2Section05BranchesStaff copy={copy} data={data} scopeQuery={scopeQuery} busy={busy} activeScreen={activeScreen} onSelectScreen={(s) => switchTab('sec05', s)} postPhase2={postPhase2} />;
    }
    if (tab === 'sec06') {
      return <Phase2Section06BankAccounting copy={copy} data={data} scopeQuery={scopeQuery} busy={busy} activeScreen={activeScreen} onSelectScreen={(s) => switchTab('sec06', s)} postPhase2={postPhase2} />;
    }
    return <Phase2Section07MembershipShares copy={copy} data={data} scopeQuery={scopeQuery} busy={busy} activeScreen={activeScreen} onSelectScreen={(s) => switchTab('sec07', s)} postPhase2={postPhase2} />;
  }

  return (
    <div className="nidhi-setup-shell" data-phase2-hydrated={hydrated ? '1' : undefined}>
      <PageHeader
        as="h2"
        variant="hero"
        size="sm"
        title={copy.ph2WorkspaceTitle}
        subtitle={copy.ph2WorkspaceSubtitle}
        leading={<DashboardIllustration variant="company-pillar" size="sm" />}
        actions={(
          <div className="ph1-action-row nidhi-setup-hero-actions">
            <ActionButton
              type="button"
              variant="primary-pill"
              size="sm"
              icon="auto_awesome"
              onClick={() => switchTab(firstActionable)}
            >
              {copy.ph1OpenWizardBtn}
            </ActionButton>
            <ActionLink href={buildHref(NIDHI_CUSTOMER_COMPANY_SETUP_PATH)} variant="outline-pill" size="sm" testId="switch-to-phase1">
              {copy.ph2PhaseSwitch1}
            </ActionLink>
            <ActionLink href={buildHref(NIDHI_CUSTOMER_COMPANY_SETUP_PATH, { phase: '3' })} variant="outline-pill" size="sm" testId="switch-to-phase3">
              {copy.ph3PhaseSwitch3}
            </ActionLink>
          </div>
        )}
      />

      <section className="nidhi-setup-case-strip" data-testid="phase2-case-header">
        <div className="nidhi-setup-case-strip__row">
          <div className="nidhi-setup-case-strip__badges">
            <strong className="nidhi-setup-case-strip__name">{phase1Ref.legalEntityName || copy.ph1NavCompanySetup}</strong>
            <StatusBadge status="SANDBOX" label="SANDBOX" tone="warning" size="sm" />
            <StatusBadge status="SANDBOX" label="SANDBOX" tone="info" size="sm" />
            <StatusBadge status={readiness.overallReadiness} tone={statusTone(readiness.overallReadiness)} size="sm" />
            <span className="badge badge-neutral">{`${copy.ph2Phase1DepLabel}: ${readiness.phase1DependencyStatus}`}</span>
            {actor.isReadOnlyViewer && <StatusBadge status="READ_ONLY" tone="warning" label={copy.ph2ReadOnlyNotice} size="sm" />}
          </div>
          <form className="nidhi-setup-asof-form" onSubmit={handleAsOfApply}>
            <label htmlFor="ph2-as-of-date">{copy.ph1AsOfDateLabel}</label>
            <div className="nidhi-setup-asof-form__controls">
              <input id="ph2-as-of-date" type="date" className="form-control" value={asOfInput} onChange={(e) => setAsOfInput(e.target.value)} />
              <button type="submit" className="btn btn-secondary btn-sm" disabled={busy}>{copy.ph1ApplyAsOfBtn}</button>
            </div>
          </form>
        </div>
      </section>

      {errorMsg && <InlineNotice tone="danger" message={errorMsg} />}
      {statusMsg && <InlineNotice tone="success" message={statusMsg} />}

      <StepTimeline
        variant="theme-band"
        size="sm"
        tone="primary"
        ariaLabel={copy.ph2WorkspaceTitle}
        steps={timelineSteps}
      />

      <div className="nidhi-setup-step-bar">
        <p className="nidhi-setup-overview-tip">{copy.ph1StepTipOverview}</p>
        <ActionButton
          type="button"
          variant="outline-pill"
          size="sm"
          icon="auto_awesome"
          testId="phase2-tab-overview"
          onClick={() => switchTab(firstActionable)}
        >
          {copy.ph1OpenWizardBtn}
        </ActionButton>
      </div>

      <section className="nidhi-setup-layout" data-testid="screen-p2-s01">
        <SetupStepBoard
          variant="guided-cards"
          size="md"
          ariaLabel={copy.ph2WorkspaceTitle}
          items={boardItems}
        />
        {renderSummarySidebar(false)}
      </section>

      <PanelCard variant="tip-wave" size="sm" icon="lightbulb" iconTone="warning" title={copy.ph1QuickTipsTitle}>
        <p className="nidhi-setup-overview-tip">{copy.ph1QuickTipsBody}</p>
      </PanelCard>

      <ModalDialog
        open={wizardOpen}
        onClose={closeWizardToOverview}
        variant="wizard"
        size="lg"
        icon="account_tree"
        title={copy.ph2WizardPopupTitle}
        subtitle={copy.ph2WizardPopupSubtitle}
        closeLabel={copy.ph1CloseWizardBtn}
        footer={(
          <div className="nidhi-setup-wizard-footer">
            <span className="nidhi-modal__subtitle">
              {`${copy.uiStepLabel} ${Math.max(1, currentWizardIndex + 1)} ${copy.uiOf} ${WIZARD_STEPS.length} · ${doneCount} / 3 · ${progressPct}% · ${activeScreen}`}
            </span>
            <div className="nidhi-setup-wizard-nav">
              <ActionButton
                type="button"
                variant="outline-pill"
                size="sm"
                icon="arrow_back"
                disabled={currentWizardIndex <= 0}
                onClick={() => switchTab(WIZARD_STEPS[Math.max(0, currentWizardIndex - 1)])}
              >
                {copy.ph1PrevStepBtn}
              </ActionButton>
              {currentWizardIndex < WIZARD_STEPS.length - 1 ? (
                <ActionButton
                  type="button"
                  variant="primary-pill"
                  size="sm"
                  icon="arrow_forward"
                  onClick={() => switchTab(WIZARD_STEPS[Math.min(WIZARD_STEPS.length - 1, currentWizardIndex + 1)])}
                >
                  {copy.ph1NextStepBtn}
                </ActionButton>
              ) : (
                <ActionLink href={buildHref(NIDHI_CUSTOMER_COMPANY_SETUP_PATH, { phase: '3' })} variant="primary-pill" size="sm" icon="arrow_forward">
                  {copy.ph3PhaseSwitch3}
                </ActionLink>
              )}
              <ActionButton type="button" variant="ghost" size="sm" onClick={closeWizardToOverview}>
                {copy.ph1CloseWizardBtn}
              </ActionButton>
            </div>
          </div>
        )}
      >
        <StepTimeline
          variant="theme-band"
          size="sm"
          tone="primary"
          ariaLabel={copy.ph2WizardPopupTitle}
          steps={timelineSteps}
        />
        <div className="nidhi-setup-wizard-full">
          <PanelCard
            variant="elevated"
            size="lg"
            icon={stepIcon(currentWizardTab)}
            iconTone="primary"
            title={stepLabel(currentWizardTab)}
          >
            <div className="workspace-stack">
              {renderActiveSectionBody(currentWizardTab)}
            </div>
          </PanelCard>
        </div>
      </ModalDialog>
    </div>
  );
}
