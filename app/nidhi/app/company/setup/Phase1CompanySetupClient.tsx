'use client';

import { useRouter } from 'next/navigation';
import { useState, useSyncExternalStore, type FormEvent } from 'react';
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
  NIDHI_CUSTOMER_PHASE1_API_PATH,
} from '@/lib/nidhi/edition';
import type { Phase1ReadinessCard } from '@/lib/nidhi/phase1Calculators';
import type { Phase1Copy, Phase1OverviewData, Phase1PostFn } from './phase1Types';
import Phase1Section01Legal from './Phase1Section01Legal';
import Phase1Section02Applicability from './Phase1Section02Applicability';
import Phase1Section03FinancialNof from './Phase1Section03FinancialNof';
import Phase1Section04Reserve from './Phase1Section04Reserve';

type SetupSectionTab = 'overview' | 'legal' | 'applicability' | 'financials' | 'reserve' | 'readiness';
type WizardStepId = 'legal' | 'applicability' | 'financials' | 'reserve' | 'readiness' | 'submit';

const WIZARD_STEPS: readonly WizardStepId[] = [
  'legal',
  'applicability',
  'financials',
  'reserve',
  'readiness',
  'submit',
];

function defaultScreenForSection(sec: SetupSectionTab): string {
  switch (sec) {
    case 'overview':
      return 'P1-S01';
    case 'legal':
      return 'P1-S02';
    case 'applicability':
      return 'P1-S05';
    case 'financials':
      return 'P1-S08';
    case 'reserve':
      return 'P1-S11';
    case 'readiness':
      return 'P1-S14';
  }
}

function normalizeSection(raw?: string | null): SetupSectionTab {
  if (raw === 'legal' || raw === 'applicability' || raw === 'financials' || raw === 'reserve' || raw === 'readiness') {
    return raw;
  }
  return 'overview';
}

function statusTone(status: string): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  if (status === 'APPROVED' || status === 'PASS' || status === 'READY_FOR_NEXT_PHASE' || status === 'COMPLIANT') {
    return 'success';
  }
  if (status === 'SUBMITTED' || status === 'WAITING_ON_REVIEW' || status === 'PENDING_REVIEW' || status === 'DRAFT') {
    return 'info';
  }
  if (status === 'FAIL' || status === 'HELD' || status === 'REJECTED' || status === 'SHORTFALL' || status === 'NOT_AUTHORIZED') {
    return 'danger';
  }
  return 'warning';
}

function stepIcon(step: WizardStepId): string {
  switch (step) {
    case 'legal':
      return 'account_balance';
    case 'applicability':
      return 'balance';
    case 'financials':
      return 'paid';
    case 'reserve':
      return 'shield';
    case 'readiness':
      return 'handshake';
    case 'submit':
      return 'outlined_flag';
  }
}

export default function Phase1CompanySetupClient({
  copy,
  activeBranchId,
  scopeQuery,
  initialData,
  initialSection,
  initialScreen,
}: {
  copy: Phase1Copy;
  activeBranchId: string;
  scopeQuery: string;
  initialData: Phase1OverviewData;
  initialSection?: string | null;
  initialScreen?: string | null;
}) {
  const router = useRouter();
  const [data, setData] = useState<Phase1OverviewData>(initialData);
  const startSection = normalizeSection(initialSection);
  const startScreen = initialScreen?.trim() || defaultScreenForSection(startSection);
  const urlKey = `${startSection}|${startScreen}`;
  const [lastUrlKey, setLastUrlKey] = useState<string>(urlKey);
  const [activeTab, setActiveTab] = useState<SetupSectionTab>(startSection);
  const [activeScreen, setActiveScreen] = useState<string>(startScreen);
  const [wizardOpen, setWizardOpen] = useState<boolean>(startSection !== 'overview');
  if (urlKey !== lastUrlKey) {
    setLastUrlKey(urlKey);
    setActiveTab(startSection);
    setActiveScreen(startScreen);
    setWizardOpen(startSection !== 'overview');
  }
  const [asOfInput, setAsOfInput] = useState<string>(initialData.asOfDate);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const { actor, readiness, legalRevisions, legacyProfile } = data;
  const approvedLegal = legalRevisions.find((r) => r.status === 'APPROVED') ?? null;
  const hydrated = useSyncExternalStore(() => () => {}, () => true, () => false);

  function translateKey(key: string): string {
    const val = (copy as unknown as Record<string, unknown>)[key];
    return typeof val === 'string' ? val : key;
  }

  function stepShortLabel(step: WizardStepId): string {
    switch (step) {
      case 'legal':
        return copy.ph1Step1Short;
      case 'applicability':
        return copy.ph1Step2Short;
      case 'financials':
        return copy.ph1Step3Short;
      case 'reserve':
        return copy.ph1Step4Short;
      case 'readiness':
        return copy.ph1Step5Short;
      case 'submit':
        return copy.ph1Step6Short;
    }
  }

  function stepTip(tab: SetupSectionTab): string {
    switch (tab) {
      case 'overview':
        return copy.ph1StepTipOverview;
      case 'legal':
        return copy.ph1StepTipLegal;
      case 'applicability':
        return copy.ph1StepTipApplicability;
      case 'financials':
        return copy.ph1StepTipFinancials;
      case 'reserve':
        return copy.ph1StepTipReserve;
      case 'readiness':
        return copy.ph1StepTipReadiness;
    }
  }

  function switchSection(sec: SetupSectionTab, screenId?: string, openPopup = true) {
    const nextScreen = screenId ?? defaultScreenForSection(sec);
    setActiveTab(sec);
    setActiveScreen(nextScreen);
    if (sec === 'overview') {
      setWizardOpen(false);
    } else if (openPopup) {
      setWizardOpen(true);
    }
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('phase', '1');
      if (sec === 'overview') {
        url.searchParams.delete('section');
        url.searchParams.delete('screen');
      } else {
        url.searchParams.set('section', sec);
        url.searchParams.set('screen', nextScreen);
      }
      window.history.replaceState(null, '', url.pathname + url.search);
    }
  }

  function closeWizardToOverview() {
    setWizardOpen(false);
    setActiveTab('overview');
    setActiveScreen('P1-S01');
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('phase', '1');
      url.searchParams.delete('section');
      url.searchParams.delete('screen');
      window.history.replaceState(null, '', url.pathname + url.search);
    }
  }

  function openWizardAt(sec?: SetupSectionTab, screenId?: string) {
    const target = sec && sec !== 'overview' ? sec : firstActionableTab;
    switchSection(target, screenId, true);
  }

  async function reloadOverview(targetAsOf?: string) {
    const query = new URLSearchParams();
    if (targetAsOf) query.set('asOf', targetAsOf);
    if (activeBranchId) query.set('branch', activeBranchId);
    const res = await fetch(`${NIDHI_CUSTOMER_PHASE1_API_PATH}?${query.toString()}`, {
      headers: { 'x-branch-id': activeBranchId },
      cache: 'no-store',
    });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.data) {
      setData(json.data as Phase1OverviewData);
    }
  }

  async function handleApplyAsOf(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setErrorMsg('');
    try {
      await reloadOverview(asOfInput);
    } catch {
      setErrorMsg(copy.customerOperationFailed);
    } finally {
      setBusy(false);
    }
  }

  const postPhase1: Phase1PostFn = async (payload, onSuccess) => {
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await fetch(NIDHI_CUSTOMER_PHASE1_API_PATH, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-branch-id': activeBranchId,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(json?.error?.code ?? copy.customerOperationFailed);
        return;
      }
      if (onSuccess) {
        onSuccess(json?.data);
      }
      if (payload.command !== 'previewNofCalculation') {
        setStatusMsg(copy.ph1ActionSavedMsg);
        await reloadOverview(asOfInput);
        router.refresh();
      }
    } catch {
      setErrorMsg(copy.customerOperationFailed);
    } finally {
      setBusy(false);
    }
  };

  const phase2Href = `${NIDHI_CUSTOMER_COMPANY_SETUP_PATH}${
    scopeQuery ? `?${scopeQuery}&phase=2` : `?branch=${encodeURIComponent(activeBranchId)}&phase=2`
  }`;

  const firstPendingCard = readiness.cards.find((c) => c.evaluationStatus !== 'PASS') ?? null;
  const firstActionableTab: SetupSectionTab = firstPendingCard
    ? firstPendingCard.nextAction.sectionTab
    : 'readiness';
  const allCorePassed = readiness.passedSections >= readiness.totalSections;
  const totalWizardSteps = WIZARD_STEPS.length;
  const completedWizardSteps =
    readiness.cards.filter((c) => c.evaluationStatus === 'PASS').length +
    (allCorePassed ? 1 : 0);
  const progressPct = Math.round((readiness.passedSections / Math.max(1, readiness.totalSections)) * 100);

  const currentWizardTab: WizardStepId = activeTab === 'overview' ? firstActionableTab : activeTab;
  const currentWizardIndex = WIZARD_STEPS.indexOf(currentWizardTab);

  function goToWizardIndex(nextIdx: number) {
    const target = WIZARD_STEPS[Math.max(0, Math.min(WIZARD_STEPS.length - 1, nextIdx))];
    if (target === 'submit') {
      switchSection('readiness', 'P1-S14');
      return;
    }
    switchSection(target);
  }

  const timelineSteps: StepTimelineItem[] = WIZARD_STEPS.map((id) => {
    const matchingCard = readiness.cards.find((c) => c.nextAction.sectionTab === id);
    const isDone =
      id === 'readiness'
        ? allCorePassed
        : id === 'submit'
          ? false
          : matchingCard?.evaluationStatus === 'PASS';
    const isFail = matchingCard?.evaluationStatus === 'FAIL';
    const isActive =
      activeTab === 'overview'
        ? id === firstActionableTab || (allCorePassed && id === 'readiness')
        : activeTab === id;
    const stepStatus = isDone ? 'done' : isFail ? 'attention' : isActive ? 'active' : 'pending';
    const testId = id === 'submit' ? undefined : `phase1-tab-${id}`;

    return {
      id,
      label: stepShortLabel(id),
      icon: stepIcon(id),
      status: stepStatus,
      done: isDone,
      active: isActive,
      testId,
      onSelect: () => {
        if (id === 'submit') {
          switchSection('readiness', 'P1-S14');
          return;
        }
        switchSection(id);
      },
    };
  });

  const boardItems: SetupStepBoardItem[] = [
    ...readiness.cards.map((card, idx): SetupStepBoardItem => {
      const secTab = card.nextAction.sectionTab;
      const isDone = card.evaluationStatus === 'PASS';
      const isFail = card.evaluationStatus === 'FAIL';
      const isProvisional = !isDone && !isFail && card.approvalStatus === 'APPROVED';
      const isCurrent = !isDone && !isFail && !isProvisional && firstPendingCard?.section === card.section;
      const state: SetupStepState = isDone
        ? 'done'
        : isFail
          ? 'attention'
          : isProvisional
            ? 'provisional'
            : isCurrent
              ? 'active'
              : 'pending';
      const isReview = card.approvalStatus === 'SUBMITTED';

      return {
        id: card.section,
        stepNumber: idx + 1,
        icon: stepIcon(secTab),
        iconTone: isDone ? 'success' : isFail ? 'danger' : isProvisional ? 'info' : 'primary',
        title: translateKey(card.titleKey),
        description: `${copy.ph1ObservedCol}: ${card.observed}`,
        meta: (
          <div className="nidhi-setup-meta-row">
            <StatusBadge status={card.approvalStatus} tone={statusTone(card.approvalStatus)} label={card.approvalStatus} size="sm" />
            {card.sourceRevision && <span className="badge badge-neutral">{card.sourceRevision}</span>}
            <span className="badge badge-info">{card.responsibleRole}</span>
            {card.blockers.length > 0 && (
              <StatusBadge status="BLOCKED" tone="warning" label={card.blockers[0]} size="sm" />
            )}
          </div>
        ),
        state,
        statusLabel: isDone
          ? copy.ph1StateCompleted
          : isProvisional
            ? copy.ph1StateApprovedProvisional
            : copy.ph1StateUpNext,
        statusHint: isDone
          ? card.sourceRevision ?? card.effectiveAt ?? undefined
          : isProvisional
            ? copy.ph1StateWaitingOnPrev
            : isFail
              ? card.blockers.join(', ')
              : copy.ph1StateLockedHint,
        actionLabel: isDone || isProvisional
          ? copy.ph1StateViewDetails
          : isReview
            ? copy.ph1StateReviewNow
            : translateKey(card.nextAction.labelKey),
        actionIcon: isReview ? 'fact_check' : 'settings',
        actionHint: card.responsibleRole,
        testId: `phase1-card-${secTab}`,
        onAction: () => switchSection(secTab, card.nextAction.screenId),
      };
    }),
    {
      id: '05_READINESS_HANDOFF',
      stepNumber: 5,
      icon: stepIcon('readiness'),
      iconTone: allCorePassed ? 'success' : 'info',
      title: copy.ph1Step5Title,
      description: copy.ph1Step5Desc,
      meta: (
        <div className="nidhi-setup-meta-row">
          <StatusBadge status={readiness.overallReadiness} tone={statusTone(readiness.overallReadiness)} label={readiness.overallReadiness} size="sm" />
          <span className="badge badge-neutral">{`${readiness.passedSections} / ${readiness.totalSections}`}</span>
        </div>
      ),
      state: allCorePassed ? 'active' : 'pending',
      statusLabel: allCorePassed ? copy.ph1StateReviewNow : copy.ph1StateUpNext,
      statusHint: allCorePassed ? undefined : copy.ph1StateLockedHint,
      actionLabel: copy.ph1StateViewDetails,
      actionIcon: 'handshake',
      testId: 'phase1-card-readiness',
      onAction: () => switchSection('readiness', 'P1-S14'),
    },
    {
      id: '06_PHASE2_SUBMIT',
      stepNumber: 6,
      icon: stepIcon('submit'),
      iconTone: allCorePassed ? 'primary' : 'neutral',
      title: copy.ph1Step6Title,
      description: copy.ph1Step6Desc,
      state: 'pending',
      statusLabel: copy.ph1GoToPhase2Btn,
      statusHint: allCorePassed ? copy.ph2PhaseSwitch2 : copy.ph1StateLockedHint,
      actionLabel: copy.ph1GoToPhase2Btn,
      actionIcon: 'arrow_forward',
      testId: 'phase1-card-phase2',
      onAction: () => router.push(phase2Href),
    },
  ];

  const cardColumns: DataColumn<Phase1ReadinessCard>[] = [
    {
      key: 'section',
      label: copy.customerModuleTitle,
      render: (c) => <strong>{translateKey(c.titleKey)}</strong>,
    },
    {
      key: 'approval',
      label: copy.ph1ApprovalStatusCol,
      render: (c) => <StatusBadge status={c.approvalStatus} tone={statusTone(c.approvalStatus)} label={c.approvalStatus} />,
    },
    {
      key: 'evaluation',
      label: copy.ph1EvaluationStatusCol,
      render: (c) => <StatusBadge status={c.evaluationStatus} tone={statusTone(c.evaluationStatus)} label={c.evaluationStatus} />,
    },
    {
      key: 'observed',
      label: copy.ph1ObservedCol,
      render: (c) => <span className="muted">{c.observed}</span>,
    },
    {
      key: 'role',
      label: copy.ph1ResponsibleRoleCol,
      render: (c) => <span className="badge badge-info">{c.responsibleRole}</span>,
    },
    {
      key: 'blockers',
      label: copy.ph1BlockersCol,
      render: (c) => (
        <span className="muted">
          {c.blockers.length > 0 ? c.blockers.join(', ') : '—'}
        </span>
      ),
    },
    {
      key: 'action',
      label: copy.customerActionsCol,
      render: (c) => (
        <ActionButton
          type="button"
          variant="outline-pill"
          size="sm"
          onClick={() => switchSection(c.nextAction.sectionTab, c.nextAction.screenId)}
        >
          {translateKey(c.nextAction.labelKey)}
        </ActionButton>
      ),
    },
  ];

  function renderSummarySidebar(inModal: boolean) {
    return (
      <PanelCard
        variant="summary-cap"
        size="md"
        icon="verified"
        title={copy.ph1SummaryTitle}
        subtitle={`${readiness.passedSections} ${copy.ph1SummaryOfLabel} ${readiness.totalSections} ${copy.ph1SummaryStepsDoneSuffix}`}
      >
        <div className="nidhi-onboarding-sidebar-card">
          <div className="nidhi-onboarding-sidebar-card__hero">
            <ProgressCircle
              value={progressPct}
              label={`${readiness.passedSections} ${copy.ph1SummaryOfLabel} ${readiness.totalSections}`}
              sublabel={copy.ph1SummaryStepsDoneSuffix}
              size="lg"
              tone="primary"
            />
          </div>

          <ul className="nidhi-setup-checklist">
            {WIZARD_STEPS.map((id) => {
              const matchingCard = readiness.cards.find((c) => c.nextAction.sectionTab === id);
              const isDone =
                id === 'readiness'
                  ? allCorePassed
                  : id === 'submit'
                    ? false
                    : matchingCard?.evaluationStatus === 'PASS';
              const isActive = activeTab === id || (activeTab === 'overview' && id === firstActionableTab);

              return (
                <li key={id}>
                  <button
                    type="button"
                    className={`nidhi-setup-checklist__btn ${isDone ? 'is-done' : ''} ${isActive ? 'is-active' : ''}`.trim()}
                    onClick={() => {
                      if (id === 'submit') {
                        router.push(phase2Href);
                        return;
                      }
                      switchSection(id);
                    }}
                  >
                    <span className="material-icons-outlined" aria-hidden="true">
                      {isDone ? 'check_circle' : isActive ? 'radio_button_checked' : 'radio_button_unchecked'}
                    </span>
                    <span>{stepShortLabel(id)}</span>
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
              onClick={() => (inModal ? closeWizardToOverview() : openWizardAt())}
            >
              {inModal ? copy.ph1CloseWizardBtn : copy.ph1OpenWizardBtn}
            </ActionButton>
          </div>
        </div>
      </PanelCard>
    );
  }

  function renderActiveSectionBody(tab: SetupSectionTab) {
    if (tab === 'legal') {
      return (
        <Phase1Section01Legal
          copy={copy}
          activeBranchId={activeBranchId}
          data={data}
          busy={busy}
          activeScreen={activeScreen}
          onSelectScreen={setActiveScreen}
          postPhase1={postPhase1}
        />
      );
    }

    if (tab === 'applicability') {
      return (
        <Phase1Section02Applicability
          copy={copy}
          activeBranchId={activeBranchId}
          data={data}
          busy={busy}
          activeScreen={activeScreen}
          onSelectScreen={setActiveScreen}
          postPhase1={postPhase1}
          onRefresh={() => {
            void reloadOverview(asOfInput);
            router.refresh();
          }}
        />
      );
    }

    if (tab === 'financials') {
      return (
        <Phase1Section03FinancialNof
          copy={copy}
          activeBranchId={activeBranchId}
          data={data}
          busy={busy}
          activeScreen={activeScreen}
          onSelectScreen={setActiveScreen}
          postPhase1={postPhase1}
        />
      );
    }

    if (tab === 'reserve') {
      return (
        <Phase1Section04Reserve
          copy={copy}
          activeBranchId={activeBranchId}
          data={data}
          busy={busy}
          activeScreen={activeScreen}
          onSelectScreen={setActiveScreen}
          onOpenFinancialSection={() => switchSection('financials', 'P1-S08', true)}
          postPhase1={postPhase1}
        />
      );
    }

    if (tab === 'readiness') {
      return (
        <section className="card workspace-panel" data-testid="screen-p1-s14">
          <div className="workspace-card-head">
            <div>
              <h3>{copy.ph1ReadinessTab}</h3>
              <p className="muted">{copy.ph1OverallReadinessLabel}</p>
            </div>
            <div className="customer-badge-row">
              <StatusBadge status={readiness.overallReadiness} tone={statusTone(readiness.overallReadiness)} label={readiness.overallReadiness} />
              <StatusBadge status="SANDBOX" tone="info" label="SANDBOX" />
            </div>
          </div>

          <DataTable copy={copy} columns={cardColumns} rows={readiness.cards} rowKey={(c) => c.section} />

          <div className="ph1-subpanel nidhi-setup-readiness-subpanel">
            <h4>{copy.ph1Phase2DepsTitle}</h4>
            <ul className="ph1-list">
              {readiness.phase2Dependencies.map((dep, idx) => (
                <li key={idx}>{dep}</li>
              ))}
            </ul>
            <div className="workspace-action-bar nidhi-setup-readiness-actions">
              <ActionLink href={phase2Href} variant="primary-pill" size="sm" icon="arrow_forward">
                {copy.ph1GoToPhase2Btn}
              </ActionLink>
            </div>
          </div>
        </section>
      );
    }

    return null;
  }

  return (
    <div className="nidhi-setup-shell" data-phase1-hydrated={hydrated ? '1' : undefined}>
      {/* Compact Hero Banner */}
      <PageHeader
        as="h2"
        variant="hero"
        size="sm"
        title={copy.ph1HubTitle}
        subtitle={copy.ph1HubSubtitle}
        leading={<DashboardIllustration variant="company-pillar" size="sm" />}
        actions={(
          <div className="ph1-action-row nidhi-setup-hero-actions">
            <ActionButton
              type="button"
              variant="primary-pill"
              size="sm"
              icon="auto_awesome"
              onClick={() => openWizardAt()}
            >
              {copy.ph1OpenWizardBtn}
            </ActionButton>
            <ActionLink
              href={phase2Href}
              variant="outline-pill"
              size="sm"
              testId="switch-to-phase2"
            >
              {copy.ph2PhaseSwitch2}
            </ActionLink>
          </div>
        )}
      />

      {/* Sleek Single-Line Case Status & As-Of Strip */}
      <section className="nidhi-setup-case-strip" data-testid="phase1-case-header">
        <div className="nidhi-setup-case-strip__row">
          <div className="nidhi-setup-case-strip__badges">
            <strong className="nidhi-setup-case-strip__name">
              {approvedLegal?.legalName ?? (legacyProfile?.legalName as string | undefined) ?? data.tenant.name}
            </strong>
            {(approvedLegal?.registrationNumber ?? (legacyProfile?.registrationNumber as string | undefined)) && (
              <span className="badge badge-info">
                {approvedLegal?.registrationNumber ?? (legacyProfile?.registrationNumber as string | undefined)}
              </span>
            )}
            <StatusBadge status="SANDBOX" tone="warning" label="SANDBOX" size="sm" />
            <StatusBadge status="SANDBOX" tone="info" label={copy.ph1ProdNotAuthorizedBadge} size="sm" />
            <StatusBadge status={readiness.overallReadiness} tone={statusTone(readiness.overallReadiness)} label={readiness.overallReadiness} size="sm" />
            <span className="badge badge-neutral">
              {readiness.passedSections} / {readiness.totalSections}
            </span>
            {actor.isReadOnlyViewer && <StatusBadge status="READ_ONLY" tone="warning" label={copy.ph1ReadOnlySectionNotice} size="sm" />}
          </div>

          <form onSubmit={handleApplyAsOf} className="nidhi-setup-asof-form">
            <label htmlFor="ph1-as-of-date">{copy.ph1AsOfDateLabel}</label>
            <div className="nidhi-setup-asof-form__controls">
              <input
                id="ph1-as-of-date"
                className="form-control"
                type="date"
                value={asOfInput}
                onChange={(e) => setAsOfInput(e.target.value)}
              />
              <button type="submit" className="btn btn-secondary btn-sm" disabled={busy}>
                {copy.ph1ApplyAsOfBtn}
              </button>
            </div>
          </form>
        </div>
      </section>

      {errorMsg && <InlineNotice tone="danger" message={errorMsg} />}
      {statusMsg && <InlineNotice tone="success" message={statusMsg} />}

      {/* Highlighted Theme-Band 6-Step Icon Timeline */}
      <StepTimeline
        variant="theme-band"
        size="sm"
        tone="primary"
        ariaLabel={copy.ph1HubTitle}
        steps={timelineSteps}
      />

      {/* Compact Overview Tip Bar */}
      <div className="nidhi-setup-step-bar">
        <p className="nidhi-setup-overview-tip">{stepTip('overview')}</p>
        <div className="ph1-action-row">
          <ActionButton
            type="button"
            variant="outline-pill"
            size="sm"
            icon="auto_awesome"
            testId="phase1-tab-overview"
            onClick={() => openWizardAt()}
          >
            {copy.ph1OpenWizardBtn}
          </ActionButton>
        </div>
      </div>

      {/* Main Overview Board ALWAYS stays visible underneath */}
      <section className="nidhi-setup-layout" data-testid="screen-p1-s01">
        <SetupStepBoard
          variant="guided-cards"
          size="md"
          ariaLabel={copy.ph1HubTitle}
          items={boardItems}
        />
        {renderSummarySidebar(false)}
      </section>

      {/* Quick Tips Bottom Wave Banner */}
      <PanelCard
        variant="tip-wave"
        size="sm"
        icon="lightbulb"
        iconTone="warning"
        title={copy.ph1QuickTipsTitle}
      >
        <p className="nidhi-setup-overview-tip">{copy.ph1QuickTipsBody}</p>
      </PanelCard>

      {/* Guided Setup Wizard Popup (ALL sections open right over Overview!) */}
      <ModalDialog
        open={wizardOpen}
        onClose={closeWizardToOverview}
        variant="wizard"
        size="lg"
        icon="account_balance"
        title={copy.ph1WizardPopupTitle}
        subtitle={copy.ph1WizardPopupSubtitle}
        closeLabel={copy.ph1CloseWizardBtn}
        footer={(
          <div className="nidhi-setup-wizard-footer">
            <div className="nidhi-wizard-progress-inline">
              <StatusBadge
                status={readiness.passedSections >= readiness.totalSections ? 'APPROVED' : 'INFO'}
                label={`${readiness.passedSections}/${readiness.totalSections} · ${progressPct}%`}
              />
              <span className="nidhi-modal__subtitle">
                {`${copy.uiStepLabel} ${Math.max(1, currentWizardIndex + 1)} ${copy.uiOf} ${totalWizardSteps} · ${completedWizardSteps} ${copy.ph1SummaryStepsDoneSuffix}`}
              </span>
            </div>
            <div className="nidhi-setup-wizard-nav">
              <ActionButton
                type="button"
                variant="outline-pill"
                size="sm"
                icon="arrow_back"
                disabled={currentWizardIndex <= 0}
                onClick={() => goToWizardIndex(currentWizardIndex - 1)}
              >
                {copy.ph1PrevStepBtn}
              </ActionButton>
              {currentWizardIndex < WIZARD_STEPS.length - 2 ? (
                <ActionButton
                  type="button"
                  variant="primary-pill"
                  size="sm"
                  icon="arrow_forward"
                  onClick={() => goToWizardIndex(currentWizardIndex + 1)}
                >
                  {copy.ph1NextStepBtn}
                </ActionButton>
              ) : (
                <ActionLink href={phase2Href} variant="primary-pill" size="sm" icon="arrow_forward">
                  {copy.ph1GoToPhase2Btn}
                </ActionLink>
              )}
              <ActionButton
                type="button"
                variant="ghost"
                size="sm"
                onClick={closeWizardToOverview}
              >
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
          ariaLabel={copy.ph1WizardPopupTitle}
          steps={timelineSteps}
        />

        <PanelCard
          variant="elevated"
          size="md"
          className="nidhi-wizard-full-panel"
          icon={stepIcon(currentWizardTab)}
          iconTone="primary"
          title={stepShortLabel(currentWizardTab)}
          subtitle={stepTip(activeTab === 'overview' ? firstActionableTab : activeTab)}
        >
          <div className="workspace-stack">
            {renderActiveSectionBody(activeTab === 'overview' ? firstActionableTab : activeTab)}
          </div>
        </PanelCard>
      </ModalDialog>
    </div>
  );
}
