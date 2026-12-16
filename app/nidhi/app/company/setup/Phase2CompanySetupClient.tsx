'use client';

import Link from 'next/link';
import { useMemo, useState, useSyncExternalStore, type FormEvent } from 'react';
import { DataTable, InlineNotice, PageHeader, StatusBadge, type DataColumn } from '@/components/nidhi/ui';
import {
  NIDHI_CUSTOMER_COMPANY_PATH,
  NIDHI_CUSTOMER_COMPANY_SETUP_PATH,
  NIDHI_CUSTOMER_PHASE2_API_PATH,
} from '@/lib/nidhi/edition';
import type { Phase2Copy, Phase2OverviewData, Phase2PostFn } from './phase2Types';
import Phase2Section05BranchesStaff from './Phase2Section05BranchesStaff';
import Phase2Section06BankAccounting from './Phase2Section06BankAccounting';
import Phase2Section07MembershipShares from './Phase2Section07MembershipShares';

type Phase2Tab = 'overview' | 'tasks' | 'sec05' | 'sec06' | 'sec07';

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
  const [data, setData] = useState<Phase2OverviewData>(initialData);
  const startTab = normalizeTab(initialTab);
  const [activeTab, setActiveTab] = useState<Phase2Tab>(startTab);
  const [activeScreen, setActiveScreen] = useState<string>(initialScreen?.trim() || defaultScreenForTab(startTab));
  const [asOfInput, setAsOfInput] = useState<string>(initialData.businessDateIso);
  const [taskFilter, setTaskFilter] = useState<'ALL' | 'AWAITING_REVIEW' | 'RETURNED' | 'APPROVED_FUTURE' | 'EFFECTIVE' | 'HISTORY'>('ALL');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const hydrated = useSyncExternalStore(() => () => {}, () => true, () => false);
  const { actor, readiness, tasks, phase1Ref } = data;

  function switchTab(tab: Phase2Tab, screenId?: string) {
    const nextScreen = screenId ?? defaultScreenForTab(tab);
    setActiveTab(tab);
    setActiveScreen(nextScreen);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('phase', '2');
      url.searchParams.set('tab', tab);
      url.searchParams.set('screen', nextScreen);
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
    } catch {
      setErrorMsg('NIDHI_NETWORK_ERROR');
    } finally {
      setBusy(false);
    }
  };

  const filteredTasks = useMemo(() => {
    if (taskFilter === 'ALL') return tasks;
    return tasks.filter((t) => t.status === taskFilter);
  }, [tasks, taskFilter]);

  const taskColumns: DataColumn<(typeof tasks)[number]>[] = [
    { key: 'title', label: 'Item & Revision', render: (t) => <div><strong>{t.title}</strong><div className="ph1-muted-sm">{t.summary}</div></div> },
    { key: 'sec', label: 'Section', render: (t) => `Sec ${t.section} · ${t.screenId}` },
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
          Open {t.screenId}
        </button>
      ),
    },
  ];

  async function handleAsOfApply(e: FormEvent) {
    e.preventDefault();
    await reloadOverview(asOfInput);
  }

  return (
    <div className="nidhi-page-stack ph1-setup-root" data-phase2-hydrated={hydrated ? '1' : undefined}>
      <PageHeader
        title={copy.ph2WorkspaceTitle}
        subtitle={copy.ph2WorkspaceSubtitle}
        actions={
          <div className="ph1-action-row">
            <Link
              href={`${NIDHI_CUSTOMER_COMPANY_SETUP_PATH}?${scopeQuery}`}
              className="btn btn-secondary btn-sm"
              data-testid="switch-to-phase1"
            >
              {copy.ph2PhaseSwitch1}
            </Link>
            <Link
              href={`${NIDHI_CUSTOMER_COMPANY_SETUP_PATH}?${scopeQuery}&phase=3`}
              className="btn btn-primary btn-sm"
              data-testid="switch-to-phase3"
            >
              {copy.ph3PhaseSwitch3}
            </Link>
            <Link href={`${NIDHI_CUSTOMER_COMPANY_PATH}?${scopeQuery}`} className="btn btn-secondary btn-sm">
              ← {copy.customerNavCompany}
            </Link>
          </div>
        }
      />

      <section className="card ph1-case-header" data-testid="phase2-case-header">
        <div className="ph1-case-header-top">
          <div className="ph1-case-identity">
            <h2>{phase1Ref.legalEntityName || 'NidhiCore Company'}</h2>
            <StatusBadge status="SANDBOX" label="SANDBOX" tone="warning" />
            <StatusBadge status="NOT_AUTHORIZED" label={copy.ph1ProdNotAuthorizedBadge} tone="danger" />
            <StatusBadge status={readiness.overallReadiness} />
            {actor.isReadOnlyViewer && <StatusBadge status="READ_ONLY" tone="warning" label={copy.ph2ReadOnlyNotice} />}
          </div>
          <div className="ph1-case-actor">
            <span>{actor.name} ({actor.role} / {actor.reviewerRole ?? 'viewer'})</span>
            <span>{copy.ph2Phase1DepLabel}: <strong>{readiness.phase1DependencyStatus}</strong></span>
          </div>
        </div>
        <form className="ph1-asof-form" onSubmit={handleAsOfApply}>
          <label>
            {copy.ph1AsOfDateLabel}
            <input type="date" className="form-control" value={asOfInput} onChange={(e) => setAsOfInput(e.target.value)} />
          </label>
          <button type="submit" className="btn btn-secondary btn-sm" disabled={busy}>{copy.ph1ApplyAsOfBtn}</button>
        </form>
      </section>

      {errorMsg && <InlineNotice tone="danger" message={errorMsg} />}
      {statusMsg && <InlineNotice tone="success" message={statusMsg} />}

      <nav className="ph1-primary-tabs" role="tablist" aria-label="Phase 2 Setup Sections">
        {[
          { id: 'overview' as const, label: copy.ph2TabOverview },
          { id: 'tasks' as const, label: `${copy.ph2TabTasks} (${tasks.filter((t) => t.status === 'AWAITING_REVIEW').length})` },
          { id: 'sec05' as const, label: copy.ph2TabSec05 },
          { id: 'sec06' as const, label: copy.ph2TabSec06 },
          { id: 'sec07' as const, label: copy.ph2TabSec07 },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            data-testid={`phase2-tab-${tab.id}`}
            aria-selected={activeTab === tab.id}
            className={`ph1-primary-tab ${activeTab === tab.id ? 'is-active' : ''}`}
            onClick={() => switchTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {activeTab === 'overview' && (
        <section className="ph1-overview-grid" data-testid="screen-p2-s01">
          <article className="card ph1-section-card">
            <div className="ph1-card-head">
              <div>
                <h3>Section 05 · Branches &amp; Staff Authority</h3>
                <div className="ph1-badges-row">
                  <StatusBadge status={readiness.section05Status} />
                  <StatusBadge status={readiness.registeredOfficeReady ? 'REG_OFFICE_OK' : 'REG_OFFICE_PENDING'} />
                </div>
              </div>
            </div>
            <dl className="ph1-card-dl">
              <div><dt>{copy.ph2RegOfficeStatusLabel}</dt><dd>{readiness.registeredOfficeReady ? 'Verified & Active' : 'Pending Designation'}</dd></div>
              <div><dt>{copy.ph2OptionalBranchesLabel}</dt><dd>Active {readiness.optionalBranchesSummary.active} · Planned {readiness.optionalBranchesSummary.planned} · Held {readiness.optionalBranchesSummary.held}</dd></div>
            </dl>
            <div className="ph1-card-actions">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => switchTab('sec05', 'P2-S03')}>Open Branches &amp; Staff &rarr;</button>
            </div>
          </article>

          <article className="card ph1-section-card">
            <div className="ph1-card-head">
              <div>
                <h3>Section 06 · Banks, COA &amp; Accounting</h3>
                <div className="ph1-badges-row">
                  <StatusBadge status={readiness.section06Status} />
                  <StatusBadge status={readiness.section06BankChannelReady ? 'BANK_READY' : 'BANK_HELD'} />
                  <StatusBadge status={readiness.section06CashChannelReady ? 'CASH_READY' : 'CASH_HELD'} />
                </div>
              </div>
            </div>
            <dl className="ph1-card-dl">
              <div><dt>{copy.ph2BankChannelStatusLabel}</dt><dd>{readiness.section06BankChannelReady ? 'Verified & Reconciled' : 'Requires House Bank / COA / Opening / Period'}</dd></div>
              <div><dt>{copy.ph2CashChannelStatusLabel}</dt><dd>{readiness.section06CashChannelReady ? 'Teller Session Open' : 'Optional Cash Channel Held (Session Closed)'}</dd></div>
            </dl>
            <div className="ph1-card-actions">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => switchTab('sec06', 'P2-S08')}>Open Financial Setup &rarr;</button>
            </div>
          </article>

          <article className="card ph1-section-card">
            <div className="ph1-card-head">
              <div>
                <h3>Section 07 · Membership &amp; Share Policy</h3>
                <div className="ph1-badges-row">
                  <StatusBadge status={readiness.section07Status} />
                </div>
              </div>
            </div>
            <dl className="ph1-card-dl">
              <div><dt>{copy.ph2SharePolicyStatusLabel}</dt><dd>{readiness.section07PolicyReady ? 'Effective Version Published' : 'Requires Checker-Approved Terms'}</dd></div>
              <div><dt>{copy.ph2CapitalHeadroomLabel}</dt><dd>{readiness.section07CapitalReady ? `Issued ${data.sec07.capital.issuedShares} / Auth ${data.sec07.capital.authorizedShares ?? '-'}` : 'Authorized Capital Ceiling Pending'}</dd></div>
            </dl>
            <div className="ph1-card-actions">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => switchTab('sec07', 'P2-S14')}>Open Membership &amp; Shares &rarr;</button>
            </div>
          </article>
        </section>
      )}

      {activeTab === 'tasks' && (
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
          <DataTable copy={copy} columns={taskColumns} rows={filteredTasks} rowKey={(t) => t.id} emptyTitle="No Phase 2 tasks" emptyDescription="Tasks appear automatically as proposals are submitted." />
        </section>
      )}

      {activeTab === 'sec05' && (
        <Phase2Section05BranchesStaff copy={copy} data={data} scopeQuery={scopeQuery} busy={busy} activeScreen={activeScreen} onSelectScreen={(s) => switchTab('sec05', s)} postPhase2={postPhase2} />
      )}
      {activeTab === 'sec06' && (
        <Phase2Section06BankAccounting copy={copy} data={data} scopeQuery={scopeQuery} busy={busy} activeScreen={activeScreen} onSelectScreen={(s) => switchTab('sec06', s)} postPhase2={postPhase2} />
      )}
      {activeTab === 'sec07' && (
        <Phase2Section07MembershipShares copy={copy} data={data} scopeQuery={scopeQuery} busy={busy} activeScreen={activeScreen} onSelectScreen={(s) => switchTab('sec07', s)} postPhase2={postPhase2} />
      )}
    </div>
  );
}
