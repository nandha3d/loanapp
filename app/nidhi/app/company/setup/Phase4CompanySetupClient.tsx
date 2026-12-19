'use client';

import Link from 'next/link';
import { useState, useSyncExternalStore, type FormEvent } from 'react';
import {
  ActionButton,
  ActionLink,
  DashboardIllustration,
  InlineNotice,
  MetricStrip,
  PageHeader,
  PanelCard,
  ProgressCircle,
  StatusBadge,
  StepTimeline,
  type MetricItem,
  type StepTimelineItem,
} from '@/components/nidhi/ui';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_COMPANY_SETUP_PATH, NIDHI_CUSTOMER_PHASE4_API_PATH } from '@/lib/nidhi/edition';
import type { getPhase4SetupOverview } from '@/lib/nidhi/phase4Setup';

type Phase4Overview = Awaited<ReturnType<typeof getPhase4SetupOverview>>;
type Phase4Tab = 'readiness' | 'catalogue' | 'handoff';

function appendQuery(base: string, scopeQuery?: string): string {
  if (!scopeQuery) return base;
  const clean = scopeQuery.startsWith('?') ? scopeQuery.slice(1) : scopeQuery;
  return base.includes('?') ? `${base}&${clean}` : `${base}?${clean}`;
}

export default function Phase4CompanySetupClient({
  copy,
  activeBranchId,
  scopeQuery,
  initialData,
  initialTab,
}: {
  copy: typeof en.nidhi;
  activeBranchId: string;
  scopeQuery?: string;
  initialData: Phase4Overview;
  initialTab?: string | null;
}) {
  const hydrated = useSyncExternalStore(() => () => {}, () => true, () => false);
  const [data, setData] = useState<Phase4Overview>(initialData);
  const [tab, setTab] = useState<Phase4Tab>(
    initialTab === 'catalogue' ? 'catalogue' : initialTab === 'handoff' ? 'handoff' : 'readiness',
  );
  const [kindFilter, setKindFilter] = useState<'ALL' | 'FD' | 'RD' | 'SAVINGS' | 'LENDING'>('ALL');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger' | 'warning'; message: string } | null>(null);

  const [savCode, setSavCode] = useState('sav-std-01');
  const [savName, setSavName] = useState('Member Regular Savings');
  const [savEnabled, setSavEnabled] = useState(true);
  const [savNaReason, setSavNaReason] = useState('');
  const [savRate, setSavRate] = useState('4.00');
  const [savMinOpen, setSavMinOpen] = useState('500.00');
  const [savMinBal, setSavMinBal] = useState('200.00');
  const [savAllowZero, setSavAllowZero] = useState(false);
  const [savFrom, setSavFrom] = useState(data.businessDate);
  const [savTo, setSavTo] = useState('2028-12-31');

  async function refreshOverview() {
    const res = await fetch(`${NIDHI_CUSTOMER_PHASE4_API_PATH}?branch=${encodeURIComponent(activeBranchId)}`, {
      headers: { 'x-branch-id': activeBranchId },
    });
    const json = await res.json();
    if (res.ok && json?.data) {
      setData(json.data as Phase4Overview);
    }
  }

  async function submitPhase4Action(action: string, payload: Record<string, unknown>) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(NIDHI_CUSTOMER_PHASE4_API_PATH, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-branch-id': activeBranchId,
        },
        body: JSON.stringify({ action, ...payload }),
      });
      const json = await res.json();
      if (!res.ok || json?.error) {
        setNotice({ tone: 'danger', message: json?.error ?? copy.ph4ActionFailed });
      } else {
        setNotice({ tone: 'success', message: `${copy.ph4ActionSuccess}: ${action}` });
        await refreshOverview();
      }
    } catch {
      setNotice({ tone: 'danger', message: copy.ph4ActionFailed });
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveSavingsScheme(e: FormEvent) {
    e.preventDefault();
    const raw = JSON.stringify({ savCode, savName, savRate, savFrom, savTo, ts: Date.now() });
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
    const evidenceHash = Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');

    await submitPhase4Action('saveSavingsSchemeDraft', {
      scheme: {
        schemeCode: savCode,
        name: savName,
        enabled: savEnabled,
        notApplicableReason: savEnabled ? undefined : savNaReason,
        effectiveFrom: savFrom,
        effectiveTo: savTo,
        minOpeningBalance: savMinOpen,
        minMaintainedBalance: savMinBal,
        annualRatePct: savRate,
        allowZeroOpening: savAllowZero,
        chequeFacilityAllowed: false,
        evidenceHash,
      },
    });
  }

  const metrics: MetricItem[] = [
    { id: 'fdrd', icon: 'savings', label: copy.ph4MetricFdRdAccounts, value: `${data.counts.fdAccounts} / ${data.counts.rdAccounts}` },
    { id: 'sav', icon: 'account_balance_wallet', label: copy.ph4MetricSavingsAccounts, value: String(data.counts.savingsAccounts) },
    { id: 'loan', icon: 'account_balance', label: copy.ph4MetricSecuredLoans, value: String(data.counts.loans) },
    { id: 'block', icon: 'warning', label: copy.ph4MetricOpenBlockers, value: String(data.phase5Manifest.openBlockers.length) },
  ];

  const readyProducts = data.products.filter((p) => p.originationReady).length;
  const totalProducts = Math.max(1, data.products.length);
  const progressPct = Math.round((readyProducts / totalProducts) * 100);

  const timelineSteps: StepTimelineItem[] = [
    {
      id: 'readiness',
      label: copy.ph4TabReadiness,
      icon: 'fact_check',
      srOnlyPrefix: 'P4-S01',
      status: tab === 'readiness' ? 'active' : readyProducts === data.products.length ? 'done' : 'pending',
      onSelect: () => setTab('readiness'),
    },
    {
      id: 'catalogue',
      label: copy.ph4TabCatalogue,
      icon: 'inventory_2',
      srOnlyPrefix: 'P4-S02',
      status: tab === 'catalogue' ? 'active' : data.schemeCatalogue.length > 0 ? 'done' : 'pending',
      onSelect: () => setTab('catalogue'),
    },
    {
      id: 'handoff',
      label: copy.ph4TabHandoff,
      icon: 'assignment_turned_in',
      srOnlyPrefix: 'P4-S28',
      status: tab === 'handoff' ? 'active' : data.phase5Manifest.openBlockers.length === 0 ? 'done' : 'pending',
      onSelect: () => setTab('handoff'),
    },
  ];

  const filteredCatalogue = data.schemeCatalogue.filter((item) => kindFilter === 'ALL' || item.product === kindFilter);

  return (
    <div className="nidhi-setup-shell" data-phase4-hydrated={hydrated ? '1' : undefined}>
      <PageHeader
        as="h2"
        variant="hero"
        size="sm"
        title={copy.ph4WorkspaceTitle}
        subtitle={`${copy.ph4WorkspaceSubtitle} · ${data.businessDate}`}
        leading={<DashboardIllustration variant="growth-coins" size="sm" />}
        actions={(
          <div className="ph1-action-row nidhi-setup-hero-actions">
            <ActionButton type="button" variant="primary-pill" size="sm" icon="refresh" disabled={busy} onClick={() => void refreshOverview()}>
              {copy.ph4RefreshBtn}
            </ActionButton>
            <ActionLink href={appendQuery(`${NIDHI_CUSTOMER_COMPANY_SETUP_PATH}?phase=3`, scopeQuery)} variant="outline-pill" size="sm">
              {copy.ph3PhaseSwitch3}
            </ActionLink>
            <ActionLink href={appendQuery(`${NIDHI_CUSTOMER_COMPANY_SETUP_PATH}?phase=5`, scopeQuery)} variant="outline-pill" size="sm">
              {copy.ph5NavReadiness}
            </ActionLink>
          </div>
        )}
      />

      <InlineNotice tone="warning" message={copy.ph4SandboxOnlyNotice} />
      {notice && <InlineNotice tone={notice.tone} message={notice.message} />}

      <MetricStrip items={metrics} variant="wave-compact" size="sm" ariaLabel={copy.ph4WorkspaceTitle} />

      <StepTimeline variant="theme-band" size="sm" tone="primary" ariaLabel={copy.ph4WorkspaceTitle} steps={timelineSteps} />

      <div className="nidhi-setup-layout">
        <div className="workspace-stack">
          {tab === 'readiness' && (
            <section className="workspace-stack" aria-label={copy.ph4TabReadiness}>
              <div className="nidhi-p4-grid">
                {data.products.map((prod) => (
                  <article key={prod.product} className="card workspace-panel workspace-stack">
                    <div className="nidhi-p4-card-head">
                      <div>
                        <h3>{prod.product}</h3>
                        <p className="workspace-cell-secondary">
                          {copy.ph4ActiveVersions}: {prod.activeVersionCount} · {copy.ph4ActiveAccounts}: {prod.activeAccountCount}
                        </p>
                      </div>
                      <StatusBadge
                        status={prod.originationReady ? 'ACTIVE' : prod.enabled ? 'PENDING' : 'DRAFT'}
                        tone={prod.originationReady ? 'success' : prod.enabled ? 'warning' : 'neutral'}
                        label={prod.originationReady ? 'SANDBOX_READY' : prod.enabled ? 'HELD' : 'NOT_APPLICABLE'}
                        size="sm"
                      />
                    </div>
                    <dl className="workspace-kv-grid">
                      <div><dt>{copy.ph4PublicationReady}</dt><dd>{prod.publicationReady ? 'YES' : 'NO'}</dd></div>
                      <div><dt>{copy.ph4OriginationReady}</dt><dd>{prod.originationReady ? 'YES' : 'NO'}</dd></div>
                      <div><dt>{copy.ph4ServicingReady}</dt><dd>{prod.servicingReady ? 'YES' : 'NO'}</dd></div>
                      <div><dt>{copy.ph4ProductionExec}</dt><dd>FALSE (NO-GO)</dd></div>
                    </dl>
                    {prod.blockers.length > 0 && (
                      <ul className="workspace-stack">
                        {prod.blockers.map((b) => (
                          <li key={b.code} className="workspace-cell-secondary">
                            <strong>{b.code}</strong> ({b.ownerRole}):{' '}
                            <Link href={appendQuery(b.route, scopeQuery)}>{b.reason}</Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </article>
                ))}
              </div>

              <PanelCard variant="elevated" size="md" icon="savings" iconTone="primary" title={copy.ph4QuickSavingsSchemeTitle}>
                <form onSubmit={handleSaveSavingsScheme} className="workspace-stack">
                  <div className="nidhi-p4-grid">
                    <label className="workspace-field">
                      <span>{copy.ph4SchemeCodeLabel}</span>
                      <input className="form-control" value={savCode} onChange={(e) => setSavCode(e.target.value)} required />
                    </label>
                    <label className="workspace-field">
                      <span>{copy.ph4SchemeNameLabel}</span>
                      <input className="form-control" value={savName} onChange={(e) => setSavName(e.target.value)} required />
                    </label>
                    <label className="workspace-field">
                      <span>{copy.ph4AnnualRateLabel}</span>
                      <input className="form-control" value={savRate} onChange={(e) => setSavRate(e.target.value)} required />
                    </label>
                    <label className="workspace-field">
                      <span>{copy.ph4MinOpeningLabel}</span>
                      <input className="form-control" value={savMinOpen} onChange={(e) => setSavMinOpen(e.target.value)} required />
                    </label>
                    <label className="workspace-field">
                      <span>{copy.ph4MinMaintainedLabel}</span>
                      <input className="form-control" value={savMinBal} onChange={(e) => setSavMinBal(e.target.value)} required />
                    </label>
                    <label className="workspace-field">
                      <span>{copy.ph4EffectiveFromLabel}</span>
                      <input type="date" className="form-control" value={savFrom} onChange={(e) => setSavFrom(e.target.value)} required />
                    </label>
                    <label className="workspace-field">
                      <span>{copy.ph4EffectiveToLabel}</span>
                      <input type="date" className="form-control" value={savTo} onChange={(e) => setSavTo(e.target.value)} required />
                    </label>
                    <label className="workspace-field">
                      <span>{copy.ph4SavingsEnabledLabel}</span>
                      <select
                        className="form-control"
                        value={savEnabled ? 'true' : 'false'}
                        onChange={(e) => setSavEnabled(e.target.value === 'true')}
                      >
                        <option value="true">ENABLED</option>
                        <option value="false">NOT_APPLICABLE</option>
                      </select>
                    </label>
                    {!savEnabled && (
                      <label className="workspace-field workspace-field--full">
                        <span>{copy.ph4NotApplicableReasonLabel}</span>
                        <input
                          className="form-control"
                          value={savNaReason}
                          onChange={(e) => setSavNaReason(e.target.value)}
                          required
                        />
                      </label>
                    )}
                    <label className="workspace-field nidhi-p4-checkbox">
                      <input
                        type="checkbox"
                        checked={savAllowZero}
                        onChange={(e) => setSavAllowZero(e.target.checked)}
                      />
                      <span>{copy.ph4AllowZeroOpeningLabel}</span>
                    </label>
                  </div>
                  <div className="workspace-form-actions">
                    <ActionButton type="submit" variant="primary-pill" size="sm" disabled={busy}>
                      {copy.ph4SaveSavingsDraftBtn}
                    </ActionButton>
                  </div>
                </form>
              </PanelCard>
            </section>
          )}

          {tab === 'catalogue' && (
            <PanelCard
              variant="elevated"
              size="md"
              icon="inventory_2"
              iconTone="primary"
              title={copy.ph4TabCatalogue}
              headerAction={(
                <select
                  className="form-control nidhi-p4-filter"
                  value={kindFilter}
                  onChange={(e) => setKindFilter(e.target.value as typeof kindFilter)}
                >
                  <option value="ALL">ALL</option>
                  <option value="FD">FD</option>
                  <option value="RD">RD</option>
                  <option value="SAVINGS">SAVINGS</option>
                  <option value="LENDING">LENDING</option>
                </select>
              )}
            >
              <div className="nidhi-p5-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{copy.ph4ProductCol}</th>
                      <th>{copy.ph4SchemeCodeLabel}</th>
                      <th>{copy.ph4SchemeNameLabel}</th>
                      <th>Rev</th>
                      <th>Status</th>
                      <th>{copy.ph4WindowCol}</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCatalogue.map((item) => (
                      <tr key={`${item.product}-${item.id}`}>
                        <td>{item.product}</td>
                        <td>{item.schemeCode}</td>
                        <td>{item.name}</td>
                        <td>v{item.revisionNumber}</td>
                        <td>{item.status}</td>
                        <td>{item.effectiveFrom} .. {item.effectiveTo}</td>
                        <td>
                          <Link className="btn btn-secondary btn-sm" href={appendQuery(item.route, scopeQuery)}>
                            {copy.ph4OpenWorkspaceBtn}
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </PanelCard>
          )}

          {tab === 'handoff' && (
            <PanelCard variant="elevated" size="md" icon="assignment_turned_in" iconTone="primary" title={copy.ph4TabHandoff}>
              <div className="workspace-stack">
                <dl className="workspace-kv-grid">
                  <div><dt>{copy.ph4BusinessDateLabel}</dt><dd>{data.phase5Manifest.businessDate}</dd></div>
                  <div><dt>{copy.ph4ProductionExec}</dt><dd>{String(data.phase5Manifest.productionFinancialExecution).toUpperCase()}</dd></div>
                  <div><dt>{copy.ph4EnabledProductsLabel}</dt><dd>{data.phase5Manifest.enabledProducts.join(', ') || 'NONE'}</dd></div>
                  <div><dt>{copy.ph4ReadyOriginationLabel}</dt><dd>{data.phase5Manifest.readyForSandboxOrigination.join(', ') || 'NONE'}</dd></div>
                </dl>
                <h4>{copy.ph4MetricOpenBlockers} ({data.phase5Manifest.openBlockers.length})</h4>
                <ul className="workspace-stack">
                  {data.phase5Manifest.openBlockers.map((b, i) => (
                    <li key={`${b.product}-${b.code}-${i}`}>
                      <strong>{b.product} · {b.code}</strong> ({b.ownerRole}) —{' '}
                      <Link href={appendQuery(b.route, scopeQuery)}>{b.reason}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            </PanelCard>
          )}
        </div>

        <PanelCard
          variant="summary-cap"
          size="md"
          icon="verified"
          title={copy.ph1SummaryTitle}
          subtitle={`${readyProducts} ${copy.ph1SummaryOfLabel} ${data.products.length} ${copy.ph1SummaryStepsDoneSuffix}`}
        >
          <div className="nidhi-onboarding-sidebar-card">
            <div className="nidhi-onboarding-sidebar-card__hero">
              <ProgressCircle
                value={progressPct}
                label={`${readyProducts} ${copy.ph1SummaryOfLabel} ${data.products.length}`}
                sublabel={copy.ph4TabReadiness}
                size="lg"
                tone="primary"
              />
            </div>
            <ul className="nidhi-setup-checklist">
              {timelineSteps.map((step) => {
                const isActive = tab === step.id;
                const isDone = step.status === 'done';
                return (
                  <li key={step.id}>
                    <button
                      type="button"
                      className={`nidhi-setup-checklist__btn ${isDone ? 'is-done' : ''} ${isActive ? 'is-active' : ''}`.trim()}
                      onClick={step.onSelect}
                    >
                      <span className="material-icons-outlined" aria-hidden="true">
                        {isDone ? 'check_circle' : isActive ? 'radio_button_checked' : 'radio_button_unchecked'}
                      </span>
                      <span>{step.label}</span>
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
              <p>{copy.ph4QuickTipsBody}</p>
              <ActionLink href={appendQuery(`${NIDHI_CUSTOMER_COMPANY_SETUP_PATH}?phase=5`, scopeQuery)} variant="outline-pill" size="sm" icon="arrow_forward">
                {copy.ph5NavReadiness}
              </ActionLink>
            </div>
          </div>
        </PanelCard>
      </div>

      <PanelCard variant="tip-wave" size="sm" icon="lightbulb" iconTone="warning" title={copy.ph4QuickTipsTitle}>
        <p className="nidhi-setup-overview-tip">{copy.ph4QuickTipsBody}</p>
      </PanelCard>
    </div>
  );
}
