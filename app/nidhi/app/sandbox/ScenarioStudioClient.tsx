'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  InlineNotice,
  MetricStrip,
  PageHeader,
  SectionTabs,
  StatusBadge,
  type MetricItem,
} from '@/components/nidhi/ui';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_SANDBOX_API_PATH } from '@/lib/nidhi/edition';
import type { getSandboxStudioOverview } from '@/lib/nidhi/execution/scenarioStudio';
import type { ScenarioConfigInput, ScenarioGroup } from '@/lib/nidhi/execution/scenarioRunner';
import type { PaymentOutcomeType } from '@/lib/nidhi/execution/types';

type StudioOverview = Awaited<ReturnType<typeof getSandboxStudioOverview>>;

const SCENARIO_GROUPS: Array<'ALL' | ScenarioGroup> = [
  'ALL',
  'FAILURE_RECOVERY',
  'PAYMENT_SETTLEMENT',
  'FIXED_DEPOSITS',
  'RECURRING_DEPOSITS',
  'SAVINGS',
  'SECURED_LENDING',
  'COLLATERAL_CUSTODY',
  'ACCOUNTING_RECONCILIATION',
  'SECURITY_AUTHORIZATION',
  'CONCURRENCY',
];

const OUTCOME_OPTIONS: PaymentOutcomeType[] = [
  'TIMEOUT',
  'UNKNOWN',
  'SUCCESS',
  'FAILED',
  'PENDING',
  'DELAYED_CONFIRMATION',
  'DUPLICATE_CONFIRMATION',
  'OUT_OF_ORDER',
  'PARTIAL_PAYMENT',
  'INCORRECT_AMOUNT',
  'INCORRECT_CURRENCY',
  'INVALID_REFERENCE',
  'INVALID_SIGNATURE',
  'CONFLICTING_STATUS',
  'PROVIDER_UNAVAILABLE',
  'NETWORK_INTERRUPTION',
  'CRASH_AFTER_CONFIRM',
];

export default function ScenarioStudioClient({
  copy,
  activeBranchId,
  initialData,
}: {
  copy: typeof en.nidhi;
  activeBranchId: string;
  initialData: StudioOverview;
}) {
  const [hydrated, setHydrated] = useState(false);
  const [data, setData] = useState<StudioOverview>(initialData);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'info' | 'success' | 'warning' | 'danger'; text: string } | null>(null);

  const [selectedGroup, setSelectedGroup] = useState<'ALL' | ScenarioGroup>('ALL');
  const [selectedCode, setSelectedCode] = useState<string>(initialData.catalog[0]?.code ?? '');
  const [activeTab, setActiveTab] = useState<'studio' | 'timeline' | 'readiness' | 'gateway'>('studio');

  const [clockReason, setClockReason] = useState('Synthetic period progression check');
  const [customDate, setCustomDate] = useState(initialData.clockDate);
  const [config, setConfig] = useState<ScenarioConfigInput>({
    memberId: initialData.members[0]?.id ?? '',
    schemeCode: initialData.schemes[0]?.schemeCode ?? '',
    amount: initialData.catalog[0]?.defaultAmount ?? '25000.00',
    businessDate: initialData.clockDate,
    paymentOutcome: initialData.catalog[0]?.defaultOutcome ?? 'TIMEOUT',
    callbackDelayMs: 0,
    duplicateCallbackCount: 2,
    settlementOutcome: 'CONFIRMED',
    failureInjectionPoint: 'NONE',
    pauseAfterStep: 0,
    seed: 'STUDIO-SEED-001',
  });
  const [exportedEvidence, setExportedEvidence] = useState<string | null>(null);

  useEffect(() => {
    setHydrated(true);
  }, []);

  const filteredCatalog = useMemo(
    () =>
      selectedGroup === 'ALL'
        ? data.catalog
        : data.catalog.filter((c) => c.group === selectedGroup),
    [data.catalog, selectedGroup],
  );

  const selectedRun = data.recentRuns[0] ?? null;
  const runEvidence = (selectedRun?.summary as { evidence?: Record<string, string> } | null)?.evidence ?? null;

  const metrics: MetricItem[] = useMemo(
    () => [
      {
        id: 'sbx-clock',
        label: copy.sbxCurrentBusinessDate,
        value: data.clockDate,
        icon: 'event',
        helper: 'SANDBOX_CLOCK',
      },
      {
        id: 'sbx-catalog',
        label: copy.sbxScenarioCatalogueTitle,
        value: String(data.catalog.length),
        icon: 'science',
        helper: `${data.recentRuns.length} runs logged`,
      },
      {
        id: 'sbx-prod-gate',
        label: copy.sbxProdReadinessTitle,
        value: data.readinessReport.status,
        icon: 'verified_user',
        helper: `productionFinancialExecution = ${String(data.productionFinancialExecution)}`,
      },
      {
        id: 'sbx-gateway',
        label: 'Virtual Intents / Webhooks',
        value: `${data.recentIntents.length} / ${data.recentWebhooks.length}`,
        icon: 'hub',
        helper: `${data.recentBankLines.length} bank lines`,
      },
    ],
    [copy, data],
  );

  async function postAction(action: string, payload?: Record<string, unknown>) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(NIDHI_CUSTOMER_SANDBOX_API_PATH, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-branch-id': activeBranchId,
        },
        body: JSON.stringify({ action, payload }),
      });
      const json = await res.json();
      if (!res.ok || json.error) {
        setNotice({ tone: 'danger', text: json.error ?? 'Operation blocked or failed' });
        return null;
      }
      if (json.data?.overview) {
        setData(json.data.overview);
        setCustomDate(json.data.overview.clockDate);
      }
      return json.data?.data ?? json.data;
    } catch (err) {
      setNotice({ tone: 'danger', text: err instanceof Error ? err.message : 'Request failed' });
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function handleExportEvidence() {
    const out = await postAction('exportEvidence');
    if (out) {
      setExportedEvidence(JSON.stringify(out, null, 2));
      setNotice({ tone: 'success', text: 'Sandbox evidence bundle generated cleanly.' });
    }
  }

  return (
    <div
      className="nidhi-workspace"
      data-sandbox-hydrated={hydrated ? '1' : '0'}
      style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}
    >
      <PageHeader
        title={copy.sbxWorkspaceTitle}
        subtitle={copy.sbxWorkspaceSubtitle}
        actions={(
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <StatusBadge status="SANDBOX" label="SANDBOX" tone="warning" />
            <StatusBadge status="NO-GO" label="productionFinancialExecution = false (NO-GO)" tone="danger" />
          </div>
        )}
      />

      <InlineNotice tone="warning" message={copy.sbxWatermarkBanner} />

      {notice && <InlineNotice tone={notice.tone} message={notice.text} />}

      <MetricStrip items={metrics} ariaLabel={copy.sbxWorkspaceTitle} />

      <SectionTabs
        ariaLabel={copy.sbxWorkspaceTitle}
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'studio', label: copy.sbxScenarioCatalogueTitle, count: data.catalog.length },
          { id: 'timeline', label: copy.sbxTimelineTitle, count: selectedRun?.steps.length ?? 0 },
          { id: 'gateway', label: 'Gateway · Webhooks · Virtual Bank', count: data.recentIntents.length },
          { id: 'readiness', label: copy.sbxProdReadinessTitle, count: data.readinessReport.missingPrerequisites.length },
        ]}
      />

      {activeTab === 'studio' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
          {/* Controlled Business Clock Card */}
          <section
            style={{
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: '12px',
              padding: '1.1rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.75rem',
            }}
          >
            <h2 style={{ margin: 0, fontSize: '1rem', color: 'var(--text)' }}>{copy.sbxClockTitle}</h2>
            <div style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
              {copy.sbxCurrentBusinessDate}: <strong style={{ color: 'var(--primary)' }}>{data.clockDate}</strong>
            </div>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.85rem' }}>
              <span>{copy.sbxClockAdvanceReason}</span>
              <input
                type="text"
                value={clockReason}
                onChange={(e) => setClockReason(e.target.value)}
                style={{ padding: '0.5rem', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)' }}
              />
            </label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              <button
                type="button"
                disabled={busy}
                onClick={() => postAction('advanceClock', { preset: 'DAY', reason: clockReason }).then((res) => res && setNotice({ tone: 'success', text: `Business clock -> ${res.currentDate}` }))}
                style={{ padding: '0.45rem 0.75rem', borderRadius: '8px', border: '1px solid var(--primary-border)', background: 'var(--primary-tint)', color: 'var(--primary)', cursor: 'pointer', fontWeight: 600 }}
              >
                {copy.sbxAdvanceDayBtn}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => postAction('advanceClock', { preset: 'WEEK', reason: clockReason }).then((res) => res && setNotice({ tone: 'success', text: `Business clock -> ${res.currentDate}` }))}
                style={{ padding: '0.45rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', cursor: 'pointer' }}
              >
                {copy.sbxAdvanceWeekBtn}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => postAction('advanceClock', { preset: 'MONTH', reason: clockReason }).then((res) => res && setNotice({ tone: 'success', text: `Business clock -> ${res.currentDate}` }))}
                style={{ padding: '0.45rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', cursor: 'pointer' }}
              >
                {copy.sbxAdvanceMonthBtn}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => postAction('advanceClock', { preset: 'MONTH_END', reason: clockReason }).then((res) => res && setNotice({ tone: 'success', text: `Business clock -> ${res.currentDate}` }))}
                style={{ padding: '0.45rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', cursor: 'pointer' }}
              >
                {copy.sbxAdvanceMonthEndBtn}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => postAction('advanceClock', { preset: 'FY_END', reason: clockReason }).then((res) => res && setNotice({ tone: 'success', text: `Business clock -> ${res.currentDate}` }))}
                style={{ padding: '0.45rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', cursor: 'pointer' }}
              >
                {copy.sbxAdvanceFyEndBtn}
              </button>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <input
                type="date"
                value={customDate}
                onChange={(e) => setCustomDate(e.target.value)}
                style={{ padding: '0.4rem', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)' }}
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => postAction('advanceClock', { preset: 'CUSTOM', customDate, reason: clockReason }).then((res) => res && setNotice({ tone: 'success', text: `Business clock -> ${res.currentDate}` }))}
                style={{ padding: '0.45rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', cursor: 'pointer' }}
              >
                Set Forward Date
              </button>
            </div>
          </section>

          {/* Scenario Configuration Card */}
          <section
            style={{
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: '12px',
              padding: '1.1rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.75rem',
            }}
          >
            <h2 style={{ margin: 0, fontSize: '1rem', color: 'var(--text)' }}>{copy.sbxScenarioConfigTitle}</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.6rem', fontSize: '0.85rem' }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', minWidth: 0 }}>
                <span>Domain Group</span>
                <select
                  value={selectedGroup}
                  onChange={(e) => setSelectedGroup(e.target.value as 'ALL' | ScenarioGroup)}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '0.45rem', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)' }}
                >
                  {SCENARIO_GROUPS.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', minWidth: 0 }}>
                <span>Scenario</span>
                <select
                  value={selectedCode}
                  onChange={(e) => setSelectedCode(e.target.value)}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '0.45rem', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)' }}
                >
                  {filteredCatalog.map((sc) => (
                    <option key={sc.code} value={sc.code}>{sc.title}</option>
                  ))}
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', minWidth: 0 }}>
                <span>Amount (INR)</span>
                <input
                  type="text"
                  value={config.amount ?? ''}
                  onChange={(e) => setConfig((prev) => ({ ...prev, amount: e.target.value }))}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '0.45rem', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)' }}
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', minWidth: 0 }}>
                <span>Payment Outcome</span>
                <select
                  value={config.paymentOutcome ?? 'TIMEOUT'}
                  onChange={(e) => setConfig((prev) => ({ ...prev, paymentOutcome: e.target.value as PaymentOutcomeType }))}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '0.45rem', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)' }}
                >
                  {OUTCOME_OPTIONS.map((o) => (
                    <option key={o} value={o}>{o}</option>
                  ))}
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', minWidth: 0 }}>
                <span>Duplicate Callbacks</span>
                <input
                  type="number"
                  min={0}
                  max={5}
                  value={config.duplicateCallbackCount ?? 2}
                  onChange={(e) => setConfig((prev) => ({ ...prev, duplicateCallbackCount: Number(e.target.value) }))}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '0.45rem', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)' }}
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', minWidth: 0 }}>
                <span>Seed</span>
                <input
                  type="text"
                  value={config.seed ?? ''}
                  onChange={(e) => setConfig((prev) => ({ ...prev, seed: e.target.value }))}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '0.45rem', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)' }}
                />
              </label>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              <button
                type="button"
                disabled={busy || !selectedCode}
                onClick={() => postAction('runScenario', { scenarioCode: selectedCode, config }).then((res) => res && setNotice({ tone: res.status === 'PASS' ? 'success' : 'warning', text: `${res.scenarioCode}: ${res.status}` }))}
                style={{ padding: '0.5rem 0.9rem', borderRadius: '8px', border: 'none', background: 'var(--primary)', color: '#fff', fontWeight: 600, cursor: 'pointer' }}
              >
                {copy.sbxRunScenarioBtn}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => postAction('runGroup', { group: selectedGroup === 'ALL' ? '' : selectedGroup, config }).then((res) => res && setNotice({ tone: 'success', text: `Executed ${res.count} scenarios` }))}
                style={{ padding: '0.5rem 0.8rem', borderRadius: '8px', border: '1px solid var(--primary-border)', background: 'var(--primary-tint)', color: 'var(--primary)', fontWeight: 600, cursor: 'pointer' }}
              >
                {copy.sbxRunGroupBtn}
              </button>
              {selectedRun?.status === 'PAUSED' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => postAction('resumeRun', { runId: selectedRun.id }).then((res) => res && setNotice({ tone: 'success', text: `Resumed ${res.id} -> ${res.status}` }))}
                  style={{ padding: '0.5rem 0.8rem', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', cursor: 'pointer' }}
                >
                  {copy.sbxResumeBtn}
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={handleExportEvidence}
                style={{ padding: '0.5rem 0.8rem', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', cursor: 'pointer' }}
              >
                {copy.sbxExportEvidenceBtn}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => postAction('resetScenario').then((res) => res && setNotice({ tone: 'info', text: `Archived ${res.archivedCount} runs` }))}
                style={{ padding: '0.5rem 0.8rem', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', cursor: 'pointer' }}
              >
                {copy.sbxResetBtn}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Financial Evidence Summary of Latest Run */}
      {runEvidence && (
        <section
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: '12px',
            padding: '1rem',
          }}
        >
          <h2 style={{ margin: '0 0 0.6rem', fontSize: '0.95rem', color: 'var(--text)' }}>{copy.sbxFinancialEvidenceTitle}</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.6rem', fontSize: '0.82rem' }}>
            <div><span style={{ color: 'var(--text-secondary)' }}>Opening:</span> <strong>{runEvidence.openingBalance}</strong></div>
            <div><span style={{ color: 'var(--text-secondary)' }}>Tx Amount:</span> <strong>{runEvidence.transactionAmount}</strong></div>
            <div><span style={{ color: 'var(--text-secondary)' }}>Accrued Int:</span> <strong>{runEvidence.accruedInterest}</strong></div>
            <div><span style={{ color: 'var(--text-secondary)' }}>Paid Int:</span> <strong>{runEvidence.paidInterest}</strong></div>
            <div><span style={{ color: 'var(--text-secondary)' }}>Principal Out:</span> <strong>{runEvidence.principalOutstanding}</strong></div>
            <div><span style={{ color: 'var(--text-secondary)' }}>Tax / Penalty:</span> <strong>{runEvidence.applicableTax} / {runEvidence.applicablePenalty}</strong></div>
            <div><span style={{ color: 'var(--text-secondary)' }}>Settlement:</span> <strong>{runEvidence.settlementAmount}</strong></div>
            <div><span style={{ color: 'var(--text-secondary)' }}>Closing:</span> <strong>{runEvidence.closingBalance}</strong></div>
            <div><span style={{ color: 'var(--text-secondary)' }}>DR / CR:</span> <strong>{runEvidence.debitTotal} / {runEvidence.creditTotal}</strong></div>
            <div><span style={{ color: 'var(--text-secondary)' }}>Recon Diff:</span> <strong style={{ color: 'var(--success)' }}>{runEvidence.reconciliationDiff}</strong></div>
          </div>
        </section>
      )}

      {activeTab === 'timeline' && (
        <section
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: '12px',
            padding: '1rem',
            overflowX: 'auto',
          }}
        >
          <h2 style={{ margin: '0 0 0.75rem', fontSize: '1rem' }}>
            {copy.sbxTimelineTitle} {selectedRun ? `· ${selectedRun.scenarioCode} (${selectedRun.status})` : ''}
          </h2>
          {selectedRun ? (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>#</th>
                  <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>Step</th>
                  <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>Expected</th>
                  <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>Actual</th>
                  <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>State</th>
                  <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>Provider / Ledger Ref</th>
                  <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {selectedRun.steps.map((st) => (
                  <tr key={st.id}>
                    <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>{st.stepIndex}</td>
                    <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border)' }}><code>{st.stepCode}</code></td>
                    <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>{st.expectedOutcome}</td>
                    <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>{st.actualOutcome}</td>
                    <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>{st.transactionState}</td>
                    <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>{st.providerRef ?? '-'} / {st.ledgerRef ?? '-'}</td>
                    <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>
                      <StatusBadge status={st.status} label={st.status} tone={st.status === 'PASS' ? 'success' : st.status === 'BLOCKED' ? 'warning' : 'danger'} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>No scenario runs recorded yet. Select a scenario and click Run.</p>
          )}
        </section>
      )}

      {activeTab === 'gateway' && (
        <section
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: '12px',
            padding: '1rem',
            overflowX: 'auto',
          }}
        >
          <h2 style={{ margin: '0 0 0.75rem', fontSize: '1rem' }}>Virtual Payment Intents & Webhooks</h2>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>Mode</th>
                <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>Provider Ref</th>
                <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>Operation</th>
                <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>Amount</th>
                <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>Status</th>
                <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>Settlement Ref</th>
              </tr>
            </thead>
            <tbody>
              {data.recentIntents.map((intent) => (
                <tr key={intent.id}>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>{intent.executionMode}</td>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border)' }}><code>{intent.providerIntentRef}</code></td>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>{intent.operationType}</td>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>{intent.amount}</td>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>{intent.status}</td>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>{intent.settlementRef ?? '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {activeTab === 'readiness' && (
        <section
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: '12px',
            padding: '1rem',
            overflowX: 'auto',
          }}
        >
          <h2 style={{ margin: '0 0 0.75rem', fontSize: '1rem' }}>
            {copy.sbxProdReadinessTitle} · {data.readinessReport.status}
          </h2>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>Prerequisite</th>
                <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>Satisfied</th>
                <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>Blocking Reason</th>
              </tr>
            </thead>
            <tbody>
              {data.readinessReport.prerequisites.map((p) => (
                <tr key={p.key}>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>{p.label}</td>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>
                    <StatusBadge status={p.satisfied ? 'READY' : 'BLOCKED'} label={p.satisfied ? 'READY' : 'BLOCKED'} tone={p.satisfied ? 'success' : 'warning'} />
                  </td>
                  <td style={{ padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>{p.blockingReason ?? '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {exportedEvidence && (
        <section
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: '12px',
            padding: '1rem',
          }}
        >
          <h3 style={{ margin: '0 0 0.5rem', fontSize: '0.9rem' }}>Exported Sandbox Evidence (JSON)</h3>
          <pre style={{ maxHeight: '220px', overflow: 'auto', fontSize: '0.78rem', background: 'var(--bg)', padding: '0.75rem', borderRadius: '8px' }}>
            {exportedEvidence}
          </pre>
        </section>
      )}
    </div>
  );
}
