'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import {
  InlineNotice,
  MetricStrip,
  PageHeader,
  SectionTabs,
  StatusBadge,
  type MetricItem,
} from '@/components/nidhi/ui';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_COMPANY_SETUP_PATH, NIDHI_CUSTOMER_PHASE4_API_PATH } from '@/lib/nidhi/edition';
import type { getPhase4SetupOverview } from '@/lib/nidhi/phase4Setup';

type Phase4Overview = Awaited<ReturnType<typeof getPhase4SetupOverview>>;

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
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    setHydrated(true);
  }, []);
  const [data, setData] = useState<Phase4Overview>(initialData);
  const [tab, setTab] = useState<'readiness' | 'catalogue' | 'handoff'>(
    initialTab === 'catalogue' ? 'catalogue' : initialTab === 'handoff' ? 'handoff' : 'readiness',
  );
  const [kindFilter, setKindFilter] = useState<'ALL' | 'FD' | 'RD' | 'SAVINGS' | 'LENDING'>('ALL');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger' | 'warning'; message: string } | null>(null);

  // Quick Savings Scheme Draft form (P4-S01/S17)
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

  const filteredCatalogue = data.schemeCatalogue.filter((item) => kindFilter === 'ALL' || item.product === kindFilter);

  return (
    <div className="workspace-stack" data-phase4-hydrated={hydrated ? '1' : undefined}>
      <PageHeader
        title={copy.ph4WorkspaceTitle}
        subtitle={`${copy.ph4WorkspaceSubtitle} · ${data.businessDate}`}
        actions={
          <>
            <Link
              href={appendQuery(`${NIDHI_CUSTOMER_COMPANY_SETUP_PATH}?phase=3`, scopeQuery)}
              className="btn btn-secondary"
            >
              {copy.ph3PhaseSwitch3}
            </Link>
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={refreshOverview}>
              {copy.ph4RefreshBtn}
            </button>
          </>
        }
      />

      <InlineNotice
        tone="warning"
        message={copy.ph4SandboxOnlyNotice}
      />
      {notice && <InlineNotice tone={notice.tone} message={notice.message} />}

      <MetricStrip items={metrics} ariaLabel={copy.ph4WorkspaceTitle} />

      <SectionTabs
        ariaLabel={copy.ph4WorkspaceTitle}
        activeTab={tab}
        onChange={(next) => setTab(next as typeof tab)}
        tabs={[
          { id: 'readiness', label: copy.ph4TabReadiness, count: data.products.length, icon: 'fact_check' },
          { id: 'catalogue', label: copy.ph4TabCatalogue, count: data.schemeCatalogue.length, icon: 'inventory_2' },
          { id: 'handoff', label: copy.ph4TabHandoff, count: data.phase5Manifest.openBlockers.length, icon: 'assignment_turned_in' },
        ]}
      />

      {tab === 'readiness' && (
        <section className="workspace-stack" aria-label={copy.ph4TabReadiness}>
          <div className="ph1-grid">
            {data.products.map((prod) => (
              <article key={prod.product} className="card workspace-stack">
                <div className="ph1-case-header">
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
                  />
                </div>
                <dl className="workspace-kv-grid">
                  <div>
                    <dt>{copy.ph4PublicationReady}</dt>
                    <dd>{prod.publicationReady ? 'YES' : 'NO'}</dd>
                  </div>
                  <div>
                    <dt>{copy.ph4OriginationReady}</dt>
                    <dd>{prod.originationReady ? 'YES' : 'NO'}</dd>
                  </div>
                  <div>
                    <dt>{copy.ph4ServicingReady}</dt>
                    <dd>{prod.servicingReady ? 'YES' : 'NO'}</dd>
                  </div>
                  <div>
                    <dt>{copy.ph4ProductionExec}</dt>
                    <dd>FALSE (NO-GO)</dd>
                  </div>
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

          <form onSubmit={handleSaveSavingsScheme} className="card workspace-stack">
            <h3>{copy.ph4QuickSavingsSchemeTitle}</h3>
            <div className="ph1-grid">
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
              <label className="workspace-field">
                <input
                  type="checkbox"
                  checked={savAllowZero}
                  onChange={(e) => setSavAllowZero(e.target.checked)}
                />
                <span>{copy.ph4AllowZeroOpeningLabel}</span>
              </label>
            </div>
            <div className="workspace-form-actions">
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {copy.ph4SaveSavingsDraftBtn}
              </button>
            </div>
          </form>
        </section>
      )}

      {tab === 'catalogue' && (
        <section className="card workspace-stack" aria-label={copy.ph4TabCatalogue}>
          <div className="ph1-case-header">
            <h3>{copy.ph4TabCatalogue}</h3>
            <select
              className="form-control"
              style={{ maxWidth: 220 }}
              value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value as typeof kindFilter)}
            >
              <option value="ALL">ALL</option>
              <option value="FD">FD</option>
              <option value="RD">RD</option>
              <option value="SAVINGS">SAVINGS</option>
              <option value="LENDING">LENDING</option>
            </select>
          </div>
          <div className="workspace-table-scroll">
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
        </section>
      )}

      {tab === 'handoff' && (
        <section className="card workspace-stack" aria-label={copy.ph4TabHandoff}>
          <h3>{copy.ph4TabHandoff}</h3>
          <dl className="workspace-kv-grid">
            <div>
              <dt>{copy.ph4BusinessDateLabel}</dt>
              <dd>{data.phase5Manifest.businessDate}</dd>
            </div>
            <div>
              <dt>{copy.ph4ProductionExec}</dt>
              <dd>{String(data.phase5Manifest.productionFinancialExecution).toUpperCase()}</dd>
            </div>
            <div>
              <dt>{copy.ph4EnabledProductsLabel}</dt>
              <dd>{data.phase5Manifest.enabledProducts.join(', ') || 'NONE'}</dd>
            </div>
            <div>
              <dt>{copy.ph4ReadyOriginationLabel}</dt>
              <dd>{data.phase5Manifest.readyForSandboxOrigination.join(', ') || 'NONE'}</dd>
            </div>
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
        </section>
      )}
    </div>
  );
}
