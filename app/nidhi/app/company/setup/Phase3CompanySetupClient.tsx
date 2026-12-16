'use client';

import Link from 'next/link';
import { useMemo, useState, useSyncExternalStore, type FormEvent } from 'react';
import { DataTable, InlineNotice, PageHeader, StatusBadge, type DataColumn } from '@/components/nidhi/ui';
import {
  NIDHI_CUSTOMER_COMPANY_PATH,
  NIDHI_CUSTOMER_COMPANY_SETUP_PATH,
  NIDHI_CUSTOMER_DEPOSITS_PATH,
  NIDHI_CUSTOMER_PHASE3_API_PATH,
} from '@/lib/nidhi/edition';
import type { Phase3Copy, Phase3OverviewData, Phase3PostFn } from './phase3Types';
import Phase3SectionLimits from './Phase3SectionLimits';
import Phase3SectionTax from './Phase3SectionTax';
import Phase3SectionClosureDisclosures from './Phase3SectionClosureDisclosures';

type Phase3Tab = 'overview' | 'tasks' | 'limits' | 'tax' | 'closure' | 'disclosures';

function normalizeTab(raw?: string | null): Phase3Tab {
  if (raw === 'tasks' || raw === 'limits' || raw === 'tax' || raw === 'closure' || raw === 'disclosures') return raw;
  return 'overview';
}

function defaultScreenForTab(tab: Phase3Tab): string {
  switch (tab) {
    case 'overview': return 'P3-S01';
    case 'tasks': return 'P3-S02';
    case 'limits': return 'P3-S03';
    case 'tax': return 'P3-S07';
    case 'closure': return 'P3-S11';
    case 'disclosures': return 'P3-S15';
  }
}

export default function Phase3CompanySetupClient({
  copy,
  activeBranchId,
  scopeQuery,
  initialData,
  initialTab,
  initialScreen,
}: {
  copy: Phase3Copy;
  activeBranchId: string;
  scopeQuery: string;
  initialData: Phase3OverviewData;
  initialTab?: string | null;
  initialScreen?: string | null;
}) {
  const [data, setData] = useState<Phase3OverviewData>(initialData);
  const startTab = normalizeTab(initialTab);
  const [activeTab, setActiveTab] = useState<Phase3Tab>(startTab);
  const [activeScreen, setActiveScreen] = useState<string>(initialScreen?.trim() || defaultScreenForTab(startTab));
  const [asOfInput, setAsOfInput] = useState<string>(initialData.businessDateIso);
  const [taskFilter, setTaskFilter] = useState<'ALL' | 'AWAITING_REVIEW' | 'RETURNED' | 'APPROVED_FUTURE' | 'EFFECTIVE' | 'HISTORY'>('ALL');
  const [migrationRef, setMigrationRef] = useState('p3-legacy-crosswalk-01');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const hydrated = useSyncExternalStore(() => () => {}, () => true, () => false);
  const { actor, readiness, tasks, upstream, handoffManifest, migrationBatches } = data;

  function switchTab(tab: Phase3Tab, screenId?: string) {
    const nextScreen = screenId ?? defaultScreenForTab(tab);
    setActiveTab(tab);
    setActiveScreen(nextScreen);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('phase', '3');
      url.searchParams.set('tab', tab);
      url.searchParams.set('screen', nextScreen);
      window.history.replaceState(null, '', url.pathname + url.search);
    }
  }

  async function reloadOverview(targetAsOf?: string) {
    const query = new URLSearchParams({ asOfDate: targetAsOf ?? asOfInput });
    const res = await fetch(`${NIDHI_CUSTOMER_PHASE3_API_PATH}?${query.toString()}`, {
      cache: 'no-store',
      headers: { 'x-branch-id': activeBranchId },
    });
    const body = (await res.json().catch(() => null)) as { data?: Phase3OverviewData | null; error?: string | null } | null;
    if (res.ok && !body?.error && body?.data) setData(body.data);
  }

  const postPhase3: Phase3PostFn = async (payload, onSuccess) => {
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await fetch(NIDHI_CUSTOMER_PHASE3_API_PATH, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-branch-id': activeBranchId },
        body: JSON.stringify(payload),
      });
      const body = (await res.json().catch(() => null)) as { data?: unknown; error?: string | null } | null;
      if (!res.ok || body?.error) {
        setErrorMsg(body?.error ?? 'NIDHI_PHASE3_ACTION_FAILED');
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
    {
      key: 'title',
      label: 'Item & Revision',
      render: (t) => (
        <div>
          <strong>{t.title}</strong>
          <div className="ph1-muted-sm">{t.summary}</div>
          {t.returnReason && <div className="ph1-muted-sm">Return note: {t.returnReason}</div>}
        </div>
      ),
    },
    { key: 'dom', label: 'Module', render: (t) => `${t.domain} · ${t.screenId}` },
    { key: 'eff', label: copy.customerPeriodFromLabel, render: (t) => t.effectiveAt ?? '-' },
    { key: 'st', label: copy.statusLabel, render: (t) => <StatusBadge status={t.status} /> },
    {
      key: 'act',
      label: copy.customerActionsCol,
      render: (t) => (
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => {
            const tab: Phase3Tab =
              t.domain === 'LIMITS'
                ? 'limits'
                : t.domain === 'TAX' || t.domain === 'EXEMPTION' || t.domain === 'REMITTANCE' || t.domain === 'ADJUSTMENT'
                  ? 'tax'
                  : t.domain === 'CLOSURE'
                    ? 'closure'
                    : 'disclosures';
            switchTab(tab, t.screenId);
          }}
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
    <div className="nidhi-page-stack ph1-setup-root" data-phase3-hydrated={hydrated ? '1' : undefined}>
      <PageHeader
        title={copy.ph3WorkspaceTitle}
        subtitle={copy.ph3WorkspaceSubtitle}
        actions={
          <div className="ph1-action-row">
            <Link
              href={`${NIDHI_CUSTOMER_COMPANY_SETUP_PATH}?${scopeQuery}&phase=2`}
              className="btn btn-secondary btn-sm"
              data-testid="switch-to-phase2-from-p3"
            >
              &larr; {copy.ph2PhaseSwitch2}
            </Link>
            <Link href={`${NIDHI_CUSTOMER_DEPOSITS_PATH}?${scopeQuery}`} className="btn btn-secondary btn-sm">
              {copy.customerNavDeposits}
            </Link>
            <Link href={`${NIDHI_CUSTOMER_COMPANY_PATH}?${scopeQuery}`} className="btn btn-secondary btn-sm">
              &larr; {copy.customerNavCompany}
            </Link>
          </div>
        }
      />

      <section className="card ph1-case-header" data-testid="phase3-case-header">
        <div className="ph1-case-header-top">
          <div className="ph1-case-identity">
            <h2>{copy.ph3CaseHeaderTitle}</h2>
            <StatusBadge status="SANDBOX" label="SANDBOX" tone="warning" />
            <StatusBadge status="NOT_AUTHORIZED" label={copy.ph1ProdNotAuthorizedBadge} tone="danger" />
            <StatusBadge status={readiness.overallReadiness} />
            {actor.isReadOnlyViewer && <StatusBadge status="READ_ONLY" tone="warning" label={copy.ph2ReadOnlyNotice} />}
          </div>
          <div className="ph1-case-actor">
            <span>{actor.name} ({actor.role} / {actor.reviewerRole ?? 'viewer'})</span>
            <span>NOF: <strong>INR {upstream.auditedNof ?? 'Missing'}</strong> · Rule 14: <strong>{upstream.rule14Status}</strong></span>
          </div>
        </div>
        <form className="ph1-asof-form" onSubmit={handleAsOfApply}>
          <label>
            <span>{copy.ph1AsOfDateLabel}</span>
            <input type="date" className="form-control" value={asOfInput} onChange={(e) => setAsOfInput(e.target.value)} />
          </label>
          <button type="submit" className="btn btn-secondary btn-sm" disabled={busy}>{copy.ph1ApplyAsOfBtn}</button>
          <span className="ph1-muted-sm">Screen: <strong>{activeScreen}</strong></span>
        </form>
      </section>

      {errorMsg && <InlineNotice tone="danger" message={errorMsg} />}
      {statusMsg && <InlineNotice tone="success" message={statusMsg} />}

      <nav className="ph1-primary-tabs" role="tablist" aria-label="Phase 3 Sections">
        {(
          [
            ['overview', 'P3-S01', copy.ph3TabOverview],
            ['tasks', 'P3-S02', `${copy.ph3TabTasks} (${tasks.filter((t) => t.status === 'AWAITING_REVIEW').length})`],
            ['limits', 'P3-S03', copy.ph3TabLimits],
            ['tax', 'P3-S07', copy.ph3TabTax],
            ['closure', 'P3-S11', copy.ph3TabClosure],
            ['disclosures', 'P3-S15', copy.ph3TabDisclosures],
          ] as Array<[Phase3Tab, string, string]>
        ).map(([id, screen, label]) => (
          <button
            key={id}
            type="button"
            className={activeTab === id ? 'ph1-primary-tab is-active' : 'ph1-primary-tab'}
            aria-current={activeTab === id ? 'page' : undefined}
            data-testid={`phase3-tab-${id}`}
            onClick={() => switchTab(id, screen)}
          >
            {label}
          </button>
        ))}
      </nav>

      {/* P3-S01 Financial Policy Readiness Dashboard */}
      {activeTab === 'overview' && (
        <section className="ph1-overview-grid" data-testid="screen-p3-s01">
          {readiness.cards.map((card) => (
            <article key={card.code} className="card ph1-section-card" data-testid={`p3-card-${card.code}`}>
              <div className="ph1-card-head">
                <div>
                  <h3>{copy[card.titleKey as keyof Phase3Copy] as string}</h3>
                  <div className="ph1-badges-row">
                    <StatusBadge status={card.status} />
                    <StatusBadge status={card.responsibleRole} />
                  </div>
                </div>
              </div>
              <dl className="ph1-card-dl">
                <div><dt>Observed</dt><dd>{card.observed}</dd></div>
                <div><dt>Required</dt><dd>{card.required}</dd></div>
                {card.effectiveDates && <div><dt>Effective</dt><dd>{card.effectiveDates}</dd></div>}
                {card.blocker && <div><dt>Blocker</dt><dd>{card.blocker}</dd></div>}
              </dl>
              <div className="ph1-card-actions">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => switchTab(card.sectionTab, card.screenId)}
                >
                  Open {card.screenId} &rarr;
                </button>
              </div>
            </article>
          ))}
        </section>
      )}

      {/* P3-S02 Review Inbox, Migration & Phase 4 Handoff Manifest */}
      {activeTab === 'tasks' && (
        <div className="nidhi-page-stack" data-testid="screen-p3-s02">
          <section className="card workspace-panel">
            <div className="ph1-card-head">
              <h3>P3-S02 · {copy.ph3InboxTitle}</h3>
              <div className="ph1-action-row">
                {(['ALL', 'AWAITING_REVIEW', 'RETURNED', 'APPROVED_FUTURE', 'EFFECTIVE', 'HISTORY'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    className={taskFilter === f ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                    onClick={() => setTaskFilter(f)}
                  >
                    {f} ({f === 'ALL' ? tasks.length : tasks.filter((t) => t.status === f).length})
                  </button>
                ))}
              </div>
            </div>
            <div className="nidhi-table-scroll">
              <DataTable copy={copy} columns={taskColumns} rows={filteredTasks} rowKey={(t) => t.id} emptyTitle={copy.noPolicyVersions} emptyDescription="Phase 3 tasks appear here." />
            </div>
          </section>

          <section className="card workspace-panel">
            <h3>Non-Destructive Legacy Policy Reference Migration (J6)</h3>
            <div className="workspace-form-grid">
              <label className="workspace-field">
                <span>Migration Batch Ref</span>
                <input className="form-control" value={migrationRef} onChange={(e) => setMigrationRef(e.target.value)} />
              </label>
              <div className="workspace-form-actions">
                {actor.reviewerRole === 'maker' && (
                  <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void postPhase3({ action: 'runLegacyMigration', payload: { batchRef: migrationRef.trim(), mode: 'DRY_RUN' } })}>
                    Dry-Run Migration Crosswalk
                  </button>
                )}
                {actor.reviewerRole === 'checker' && (
                  <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void postPhase3({ action: 'runLegacyMigration', payload: { batchRef: migrationRef.trim(), mode: 'APPLY' } })}>
                    Approve &amp; Record Migration
                  </button>
                )}
              </div>
            </div>
            {migrationBatches.length > 0 && (
              <pre className="ph1-code-pre" style={{ marginTop: '0.75rem' }}>
                {JSON.stringify(migrationBatches[0], null, 2)}
              </pre>
            )}
          </section>

          <section className="card workspace-panel">
            <h3>Phase 4 Product Scheme Handoff Manifest</h3>
            <pre className="ph1-code-pre">{JSON.stringify(handoffManifest, null, 2)}</pre>
          </section>
        </div>
      )}

      {activeTab === 'limits' && <Phase3SectionLimits copy={copy} data={data} busy={busy} postPhase3={postPhase3} />}
      {activeTab === 'tax' && <Phase3SectionTax copy={copy} data={data} busy={busy} postPhase3={postPhase3} />}
      {activeTab === 'closure' && <Phase3SectionClosureDisclosures copy={copy} data={data} scopeQuery={scopeQuery} busy={busy} postPhase3={postPhase3} mode="closure" />}
      {activeTab === 'disclosures' && <Phase3SectionClosureDisclosures copy={copy} data={data} scopeQuery={scopeQuery} busy={busy} postPhase3={postPhase3} mode="disclosures" />}
    </div>
  );
}
