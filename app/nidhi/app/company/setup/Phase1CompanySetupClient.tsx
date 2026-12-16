'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useSyncExternalStore, type FormEvent } from 'react';
import { DataTable, InlineNotice, PageHeader, StatusBadge, type DataColumn } from '@/components/nidhi/ui';
import { NIDHI_CUSTOMER_COMPANY_PATH, NIDHI_CUSTOMER_PHASE1_API_PATH } from '@/lib/nidhi/edition';
import type { Phase1ReadinessCard } from '@/lib/nidhi/phase1Calculators';
import type { Phase1Copy, Phase1OverviewData, Phase1PostFn } from './phase1Types';
import Phase1Section01Legal from './Phase1Section01Legal';
import Phase1Section02Applicability from './Phase1Section02Applicability';
import Phase1Section03FinancialNof from './Phase1Section03FinancialNof';
import Phase1Section04Reserve from './Phase1Section04Reserve';

type SetupSectionTab = 'overview' | 'legal' | 'applicability' | 'financials' | 'reserve' | 'readiness';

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
  const [activeTab, setActiveTab] = useState<SetupSectionTab>(startSection);
  const [activeScreen, setActiveScreen] = useState<string>(
    initialScreen?.trim() || defaultScreenForSection(startSection),
  );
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

  function switchSection(sec: SetupSectionTab, screenId?: string) {
    setActiveTab(sec);
    setActiveScreen(screenId ?? defaultScreenForSection(sec));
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

  const companyHref = `${NIDHI_CUSTOMER_COMPANY_PATH}${scopeQuery ? `?${scopeQuery}` : ''}`;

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
        <button
          type="button"
          className="btn btn-sm btn-secondary"
          onClick={() => switchSection(c.nextAction.sectionTab, c.nextAction.screenId)}
        >
          {translateKey(c.nextAction.labelKey)}
        </button>
      ),
    },
  ];

  const tabItems: Array<{ id: SetupSectionTab; label: string; screenId: string }> = [
    { id: 'overview', label: `P1-S01 · ${copy.ph1OverviewTab}`, screenId: 'P1-S01' },
    { id: 'legal', label: `01 · ${copy.ph1Sec01Tab}`, screenId: 'P1-S02' },
    { id: 'applicability', label: `02 · ${copy.ph1Sec02Tab}`, screenId: 'P1-S05' },
    { id: 'financials', label: `03 · ${copy.ph1Sec03Tab}`, screenId: 'P1-S08' },
    { id: 'reserve', label: `04 · ${copy.ph1Sec04Tab}`, screenId: 'P1-S11' },
    { id: 'readiness', label: `P1-S14 · ${copy.ph1ReadinessTab}`, screenId: 'P1-S14' },
  ];

  return (
    <div className="workspace-stack" data-phase1-hydrated={hydrated ? '1' : undefined}>
      <PageHeader
        as="h2"
        title={copy.ph1HubTitle}
        subtitle={copy.ph1HubSubtitle}
        actions={
          <div className="ph1-action-row">
            <Link
              href={`/nidhi/app/company/setup${scopeQuery ? `?${scopeQuery}&phase=2` : `?branch=${encodeURIComponent(activeBranchId)}&phase=2`}`}
              className="btn btn-primary btn-sm"
              data-testid="switch-to-phase2"
            >
              {copy.ph2PhaseSwitch2}
            </Link>
            <Link href={companyHref} className="btn btn-secondary btn-sm">
              ← {copy.ph1BackToCompanyBtn}
            </Link>
          </div>
        }
      />

      {/* Persistent Case Header */}
      <section className="card workspace-panel" data-testid="phase1-case-header">
        <div className="ph1-split">
          <div className="workspace-stack">
            <div className="customer-badge-row">
              <strong>
                {approvedLegal?.legalName ?? (legacyProfile?.legalName as string | undefined) ?? data.tenant.name}
              </strong>
              <span className="badge badge-info">
                {approvedLegal?.registrationNumber ?? (legacyProfile?.registrationNumber as string | undefined) ?? '—'}
              </span>
              <StatusBadge status="SANDBOX" tone="warning" label="SANDBOX" />
              <StatusBadge status="NOT_AUTHORIZED" tone="danger" label={copy.ph1ProdNotAuthorizedBadge} />
              <StatusBadge status={readiness.overallReadiness} tone={statusTone(readiness.overallReadiness)} label={readiness.overallReadiness} />
            </div>
            <div className="customer-badge-row">
              <span className="muted">
                {actor.name} ({actor.role} / {actor.reviewerRole})
              </span>
              {actor.isReadOnlyViewer && <StatusBadge status="READ_ONLY" tone="warning" label={copy.ph1ReadOnlySectionNotice} />}
              <span className="badge badge-neutral">
                {readiness.passedSections} / {readiness.totalSections}
              </span>
              <StatusBadge status={data.operatingStatus.status} tone="info" label={data.operatingStatus.status} />
            </div>
          </div>

          <form onSubmit={handleApplyAsOf} className="form-inline">
            <label htmlFor="ph1-as-of-date">{copy.ph1AsOfDateLabel}</label>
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
          </form>
        </div>
      </section>

      {errorMsg && <InlineNotice tone="danger" message={errorMsg} />}
      {statusMsg && <InlineNotice tone="success" message={statusMsg} />}

      {/* Primary Section Tabs */}
      <nav className="ph1-subnav" aria-label={copy.ph1HubTitle}>
        {tabItems.map((tab) => (
          <button
            key={tab.id}
            type="button"
            data-testid={`phase1-tab-${tab.id}`}
            className={`btn btn-sm ${activeTab === tab.id ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => switchSection(tab.id, tab.screenId)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {/* P1-S01 · Phase 1 Company Setup Overview */}
      {activeTab === 'overview' && (
        <section className="workspace-stack" data-testid="screen-p1-s01">
          <div className="ph1-cards-grid">
            {readiness.cards.map((card) => (
              <article
                key={card.section}
                className="card workspace-panel"
                data-testid={`phase1-card-${card.nextAction.sectionTab}`}
              >
                <div className="workspace-card-head">
                  <h3>{translateKey(card.titleKey)}</h3>
                  <StatusBadge status={card.evaluationStatus} tone={statusTone(card.evaluationStatus)} label={card.evaluationStatus} />
                </div>
                <div className="customer-badge-row">
                  <StatusBadge status={card.approvalStatus} tone={statusTone(card.approvalStatus)} label={card.approvalStatus} />
                  {card.sourceRevision && <span className="badge badge-neutral">{card.sourceRevision}</span>}
                  <span className="badge badge-info">{card.responsibleRole}</span>
                </div>
                <p className="muted">
                  <strong>{copy.ph1ObservedCol}:</strong> {card.observed}
                </p>
                <p className="muted">
                  <strong>{copy.ph1ExpectedCol}:</strong> {card.required}
                </p>
                {card.blockers.length > 0 && (
                  <p className="muted">
                    <strong>{copy.ph1BlockersCol}:</strong> {card.blockers.join(', ')}
                  </p>
                )}
                <div className="workspace-action-bar">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => switchSection(card.nextAction.sectionTab, card.nextAction.screenId)}
                  >
                    {translateKey(card.nextAction.labelKey)} →
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Section 01 · P1-S02 & P1-S03 */}
      {activeTab === 'legal' && (
        <Phase1Section01Legal
          copy={copy}
          activeBranchId={activeBranchId}
          data={data}
          busy={busy}
          activeScreen={activeScreen}
          onSelectScreen={setActiveScreen}
          postPhase1={postPhase1}
        />
      )}

      {/* Section 02 · P1-S04 .. P1-S07 */}
      {activeTab === 'applicability' && (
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
      )}

      {/* Section 03 · P1-S08 .. P1-S10 */}
      {activeTab === 'financials' && (
        <Phase1Section03FinancialNof
          copy={copy}
          activeBranchId={activeBranchId}
          data={data}
          busy={busy}
          activeScreen={activeScreen}
          onSelectScreen={setActiveScreen}
          postPhase1={postPhase1}
        />
      )}

      {/* Section 04 · P1-S11 .. P1-S13 */}
      {activeTab === 'reserve' && (
        <Phase1Section04Reserve
          copy={copy}
          activeBranchId={activeBranchId}
          data={data}
          busy={busy}
          activeScreen={activeScreen}
          onSelectScreen={setActiveScreen}
          postPhase1={postPhase1}
        />
      )}

      {/* P1-S14 · Phase 1 Readiness & Phase 2 Handoff Dashboard */}
      {activeTab === 'readiness' && (
        <section className="card workspace-panel" data-testid="screen-p1-s14">
          <div className="workspace-card-head">
            <div>
              <h3>P1-S14 · {copy.ph1ReadinessTab}</h3>
              <p className="muted">{copy.ph1OverallReadinessLabel}</p>
            </div>
            <div className="customer-badge-row">
              <StatusBadge status={readiness.overallReadiness} tone={statusTone(readiness.overallReadiness)} label={readiness.overallReadiness} />
              <StatusBadge status="NOT_AUTHORIZED" tone="danger" label={copy.ph1ProdNotAuthorizedBadge} />
            </div>
          </div>

          <DataTable copy={copy} columns={cardColumns} rows={readiness.cards} rowKey={(c) => c.section} />

          <div className="ph1-subpanel" style={{ marginTop: 16 }}>
            <h4>{copy.ph1Phase2DepsTitle}</h4>
            <ul className="ph1-list">
              {readiness.phase2Dependencies.map((dep, idx) => (
                <li key={idx}>{dep}</li>
              ))}
            </ul>
            <div className="workspace-action-bar" style={{ marginTop: 12 }}>
              <Link href={companyHref} className="btn btn-secondary btn-sm">
                {copy.ph1BackToCompanyBtn}
              </Link>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
