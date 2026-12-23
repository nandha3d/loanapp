'use client';

import { useMemo, useState, useSyncExternalStore } from 'react';

const subscribeNoop = () => () => {};
import {
  ActionButton,
  DashboardIllustration,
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

function formatEnumLabel(raw: string): string {
  return raw
    .toLowerCase()
    .split('_')
    .map((part) => (part ? `${part[0].toUpperCase()}${part.slice(1)}` : ''))
    .join(' ');
}

export default function ScenarioStudioClient({
  copy,
  activeBranchId,
  initialData,
}: {
  copy: typeof en.nidhi;
  activeBranchId: string;
  initialData: StudioOverview;
}) {
  const hydrated = useSyncExternalStore(subscribeNoop, () => true, () => false);
  const [data, setData] = useState<StudioOverview>(initialData);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'info' | 'success' | 'warning' | 'danger'; text: string } | null>(null);

  const [selectedGroup, setSelectedGroup] = useState<'ALL' | ScenarioGroup>('ALL');
  const [selectedCode, setSelectedCode] = useState<string>(initialData.catalog[0]?.code ?? '');
  const [activeTab, setActiveTab] = useState<'studio' | 'timeline' | 'gateway' | 'readiness'>('studio');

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
        tone: 'primary',
        onClick: () => setActiveTab('studio'),
      },
      {
        id: 'sbx-catalog',
        label: `${copy.sbxScenarioCatalogueTitle}`,
        value: String(data.catalog.length),
        icon: 'science',
        tone: 'info',
        onClick: () => setActiveTab('studio'),
      },
      {
        id: 'sbx-prod-gate',
        label: copy.sbxProdReadinessTitle,
        value: data.readinessReport.status,
        icon: 'verified_user',
        tone: data.productionFinancialExecution ? 'success' : 'warning',
        onClick: () => setActiveTab('readiness'),
      },
      {
        id: 'sbx-gateway',
        label: 'Intents / Webhooks',
        value: `${data.recentIntents.length} / ${data.recentWebhooks.length}`,
        icon: 'hub',
        tone: 'neutral',
        onClick: () => setActiveTab('gateway'),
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
    <div className="workspace-stack" data-sandbox-hydrated={hydrated ? '1' : '0'}>
      <PageHeader
        as="h1"
        variant="banner"
        size="sm"
        title={copy.sbxWorkspaceTitle}
        subtitle={copy.sbxWorkspaceSubtitle}
        leading={<DashboardIllustration variant="ledger-pulse" size="sm" />}
        actions={(
          <div className="workspace-row-actions">
            <StatusBadge status="SANDBOX" label="SANDBOX" tone="warning" size="sm" />
            <ActionButton
              variant="primary-pill"
              size="md"
              icon="play_arrow"
              disabled={busy || !selectedCode}
              onClick={() =>
                void postAction('runScenario', { scenarioCode: selectedCode, config }).then(
                  (res) => res && setNotice({ tone: res.status === 'PASS' ? 'success' : 'warning', text: `${res.scenarioCode}: ${res.status}` }),
                )
              }
            >
              {copy.sbxRunScenarioBtn}
            </ActionButton>
          </div>
        )}
      />

      <InlineNotice tone="info" message={copy.sbxWatermarkBanner} />
      {notice && <InlineNotice tone={notice.tone} message={notice.text} />}

      <MetricStrip variant="wave-compact" size="sm" items={metrics} ariaLabel={copy.sbxWorkspaceTitle} />

      <SectionTabs
        ariaLabel={copy.sbxWorkspaceTitle}
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'studio', label: 'Scenarios', count: data.catalog.length, icon: 'science' },
          { id: 'timeline', label: 'Timeline', count: selectedRun?.steps.length ?? 0, icon: 'timeline' },
          { id: 'gateway', label: 'Gateway & Bank', count: data.recentIntents.length, icon: 'hub' },
          { id: 'readiness', label: 'Release Gates', count: data.readinessReport.missingPrerequisites.length, icon: 'verified_user' },
        ]}
      />

      {activeTab === 'studio' && (
        <div className="workspace-stack">
          <div className="workspace-grid-2">
            {/* Controlled Business Clock Card */}
            <section className="card workspace-panel" aria-labelledby="sbx-clock-heading">
              <div className="card-header">
                <h2 id="sbx-clock-heading">{copy.sbxClockTitle}</h2>
                <StatusBadge status="ACTIVE" label={data.clockDate} tone="primary" size="sm" />
              </div>
              <div className="workspace-form-grid">
                <label className="workspace-field workspace-field--full">
                  <span>{copy.sbxClockAdvanceReason}</span>
                  <input
                    type="text"
                    className="form-control"
                    value={clockReason}
                    onChange={(e) => setClockReason(e.target.value)}
                  />
                </label>
                <div className="workspace-field workspace-field--full">
                  <span>Quick Advance</span>
                  <div className="workspace-row-actions">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={busy}
                      onClick={() => void postAction('advanceClock', { preset: 'DAY', reason: clockReason }).then((res) => res && setNotice({ tone: 'success', text: `Business clock -> ${res.currentDate}` }))}
                    >
                      {copy.sbxAdvanceDayBtn}
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={busy}
                      onClick={() => void postAction('advanceClock', { preset: 'WEEK', reason: clockReason }).then((res) => res && setNotice({ tone: 'success', text: `Business clock -> ${res.currentDate}` }))}
                    >
                      {copy.sbxAdvanceWeekBtn}
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={busy}
                      onClick={() => void postAction('advanceClock', { preset: 'MONTH', reason: clockReason }).then((res) => res && setNotice({ tone: 'success', text: `Business clock -> ${res.currentDate}` }))}
                    >
                      {copy.sbxAdvanceMonthBtn}
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={busy}
                      onClick={() => void postAction('advanceClock', { preset: 'MONTH_END', reason: clockReason }).then((res) => res && setNotice({ tone: 'success', text: `Business clock -> ${res.currentDate}` }))}
                    >
                      {copy.sbxAdvanceMonthEndBtn}
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={busy}
                      onClick={() => void postAction('advanceClock', { preset: 'FY_END', reason: clockReason }).then((res) => res && setNotice({ tone: 'success', text: `Business clock -> ${res.currentDate}` }))}
                    >
                      {copy.sbxAdvanceFyEndBtn}
                    </button>
                  </div>
                </div>
                <label className="workspace-field">
                  <span>Forward Date</span>
                  <input
                    type="date"
                    className="form-control"
                    value={customDate}
                    onChange={(e) => setCustomDate(e.target.value)}
                  />
                </label>
                <div className="workspace-form-actions">
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={busy}
                    onClick={() => void postAction('advanceClock', { preset: 'CUSTOM', customDate, reason: clockReason }).then((res) => res && setNotice({ tone: 'success', text: `Business clock -> ${res.currentDate}` }))}
                  >
                    Set Forward Date
                  </button>
                </div>
              </div>
            </section>

            {/* Scenario Configuration Card */}
            <section className="card workspace-panel" aria-labelledby="sbx-config-heading">
              <div className="card-header">
                <h2 id="sbx-config-heading">{copy.sbxScenarioConfigTitle}</h2>
                <span className="workspace-muted">{filteredCatalog.length} available</span>
              </div>
              <div className="workspace-form-grid">
                <label className="workspace-field">
                  <span>Domain Group</span>
                  <select
                    className="form-control"
                    value={selectedGroup}
                    onChange={(e) => {
                      const nextGroup = e.target.value as 'ALL' | ScenarioGroup;
                      setSelectedGroup(nextGroup);
                      const nextList = nextGroup === 'ALL' ? data.catalog : data.catalog.filter((c) => c.group === nextGroup);
                      if (nextList.length > 0 && !nextList.some((c) => c.code === selectedCode)) {
                        setSelectedCode(nextList[0].code);
                      }
                    }}
                  >
                    {SCENARIO_GROUPS.map((g) => (
                      <option key={g} value={g}>{formatEnumLabel(g)}</option>
                    ))}
                  </select>
                </label>
                <label className="workspace-field">
                  <span>Scenario</span>
                  <select
                    className="form-control"
                    value={selectedCode}
                    onChange={(e) => setSelectedCode(e.target.value)}
                  >
                    {filteredCatalog.map((sc) => (
                      <option key={sc.code} value={sc.code}>{sc.title}</option>
                    ))}
                  </select>
                </label>
                <label className="workspace-field">
                  <span>Amount (INR)</span>
                  <input
                    type="text"
                    className="form-control"
                    value={config.amount ?? ''}
                    onChange={(e) => setConfig((prev) => ({ ...prev, amount: e.target.value }))}
                  />
                </label>
                <label className="workspace-field">
                  <span>Payment Outcome</span>
                  <select
                    className="form-control"
                    value={config.paymentOutcome ?? 'TIMEOUT'}
                    onChange={(e) => setConfig((prev) => ({ ...prev, paymentOutcome: e.target.value as PaymentOutcomeType }))}
                  >
                    {OUTCOME_OPTIONS.map((o) => (
                      <option key={o} value={o}>{formatEnumLabel(o)}</option>
                    ))}
                  </select>
                </label>
                <label className="workspace-field">
                  <span>Duplicate Callbacks</span>
                  <input
                    type="number"
                    className="form-control"
                    min={0}
                    max={5}
                    value={config.duplicateCallbackCount ?? 2}
                    onChange={(e) => setConfig((prev) => ({ ...prev, duplicateCallbackCount: Number(e.target.value) }))}
                  />
                </label>
                <label className="workspace-field">
                  <span>Seed</span>
                  <input
                    type="text"
                    className="form-control"
                    value={config.seed ?? ''}
                    onChange={(e) => setConfig((prev) => ({ ...prev, seed: e.target.value }))}
                  />
                </label>
              </div>
              <div className="workspace-row-actions">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={busy || !selectedCode}
                  onClick={() => void postAction('runScenario', { scenarioCode: selectedCode, config }).then((res) => res && setNotice({ tone: res.status === 'PASS' ? 'success' : 'warning', text: `${res.scenarioCode}: ${res.status}` }))}
                >
                  {copy.sbxRunScenarioBtn}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={busy}
                  onClick={() => void postAction('runGroup', { group: selectedGroup === 'ALL' ? '' : selectedGroup, config }).then((res) => res && setNotice({ tone: 'success', text: `Executed ${res.count} scenarios` }))}
                >
                  {copy.sbxRunGroupBtn}
                </button>
                {selectedRun?.status === 'PAUSED' && (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={busy}
                    onClick={() => void postAction('resumeRun', { runId: selectedRun.id }).then((res) => res && setNotice({ tone: 'success', text: `Resumed ${res.id} -> ${res.status}` }))}
                  >
                    {copy.sbxResumeBtn}
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={busy}
                  onClick={() => void handleExportEvidence()}
                >
                  {copy.sbxExportEvidenceBtn}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={busy}
                  onClick={() => void postAction('resetScenario').then((res) => res && setNotice({ tone: 'info', text: `Archived ${res.archivedCount} runs` }))}
                >
                  {copy.sbxResetBtn}
                </button>
              </div>
            </section>
          </div>

          {runEvidence && (
            <section className="card workspace-panel" aria-labelledby="sbx-evidence-heading">
              <div className="card-header">
                <h2 id="sbx-evidence-heading">{copy.sbxFinancialEvidenceTitle}</h2>
                <StatusBadge
                  status={runEvidence.reconciliationDiff === '0.00' ? 'RECONCILED' : 'DIFF'}
                  label={`Recon Diff: ${runEvidence.reconciliationDiff}`}
                  tone={runEvidence.reconciliationDiff === '0.00' ? 'success' : 'warning'}
                  size="sm"
                />
              </div>
              <dl className="workspace-kv-list">
                <div><dt>Opening</dt><dd>{runEvidence.openingBalance}</dd></div>
                <div><dt>Tx Amount</dt><dd>{runEvidence.transactionAmount}</dd></div>
                <div><dt>Accrued Int</dt><dd>{runEvidence.accruedInterest}</dd></div>
                <div><dt>Paid Int</dt><dd>{runEvidence.paidInterest}</dd></div>
                <div><dt>Principal Out</dt><dd>{runEvidence.principalOutstanding}</dd></div>
                <div><dt>Tax / Penalty</dt><dd>{runEvidence.applicableTax} / {runEvidence.applicablePenalty}</dd></div>
                <div><dt>Settlement</dt><dd>{runEvidence.settlementAmount}</dd></div>
                <div><dt>Closing</dt><dd>{runEvidence.closingBalance}</dd></div>
                <div><dt>Debit Total</dt><dd>{runEvidence.debitTotal}</dd></div>
                <div><dt>Credit Total</dt><dd>{runEvidence.creditTotal}</dd></div>
              </dl>
            </section>
          )}
        </div>
      )}

      {activeTab === 'timeline' && (
        <section className="card workspace-panel" aria-labelledby="sbx-timeline-heading">
          <div className="card-header">
            <h2 id="sbx-timeline-heading">
              {copy.sbxTimelineTitle} {selectedRun ? `· ${selectedRun.scenarioCode}` : ''}
            </h2>
            {selectedRun && (
              <StatusBadge
                status={selectedRun.status}
                label={selectedRun.status}
                tone={selectedRun.status === 'PASS' ? 'success' : selectedRun.status === 'PAUSED' ? 'warning' : 'danger'}
                size="sm"
              />
            )}
          </div>
          {selectedRun ? (
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Step</th>
                    <th>Expected</th>
                    <th>Actual</th>
                    <th>State</th>
                    <th>Provider / Ledger Ref</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedRun.steps.map((st) => (
                    <tr key={st.id}>
                      <td>{st.stepIndex}</td>
                      <td><code>{st.stepCode}</code></td>
                      <td>{st.expectedOutcome}</td>
                      <td>{st.actualOutcome}</td>
                      <td>{st.transactionState}</td>
                      <td>{st.providerRef ?? '-'} / {st.ledgerRef ?? '-'}</td>
                      <td>
                        <StatusBadge
                          status={st.status}
                          label={st.status}
                          tone={st.status === 'PASS' ? 'success' : st.status === 'BLOCKED' ? 'warning' : 'danger'}
                          size="sm"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="workspace-muted">No scenario runs recorded yet. Select a scenario and click Run.</p>
          )}
        </section>
      )}

      {activeTab === 'gateway' && (
        <section className="card workspace-panel" aria-labelledby="sbx-gateway-heading">
          <div className="card-header">
            <h2 id="sbx-gateway-heading">Virtual Payment Intents & Webhooks</h2>
            <span className="workspace-muted">{data.recentBankLines.length} bank lines</span>
          </div>
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>Mode</th>
                  <th>Provider Ref</th>
                  <th>Operation</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Settlement Ref</th>
                </tr>
              </thead>
              <tbody>
                {data.recentIntents.length === 0 ? (
                  <tr><td colSpan={6} className="workspace-muted">No virtual payment intents yet.</td></tr>
                ) : data.recentIntents.map((intent) => (
                  <tr key={intent.id}>
                    <td>{intent.executionMode}</td>
                    <td><code>{intent.providerIntentRef}</code></td>
                    <td>{intent.operationType}</td>
                    <td>{intent.amount}</td>
                    <td><StatusBadge status={intent.status} label={intent.status} tone="info" size="sm" /></td>
                    <td>{intent.settlementRef ?? '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeTab === 'readiness' && (
        <section className="card workspace-panel" aria-labelledby="sbx-readiness-heading">
          <div className="card-header">
            <h2 id="sbx-readiness-heading">{copy.sbxProdReadinessTitle}</h2>
            <StatusBadge
              status={data.readinessReport.status}
              label={data.readinessReport.status}
              tone={data.productionFinancialExecution ? 'success' : 'warning'}
              size="sm"
            />
          </div>
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>Prerequisite</th>
                  <th>Satisfied</th>
                  <th>Blocking Reason</th>
                </tr>
              </thead>
              <tbody>
                {data.readinessReport.prerequisites.map((p) => (
                  <tr key={p.key}>
                    <td>{p.label}</td>
                    <td>
                      <StatusBadge
                        status={p.satisfied ? 'READY' : 'BLOCKED'}
                        label={p.satisfied ? 'READY' : 'BLOCKED'}
                        tone={p.satisfied ? 'success' : 'warning'}
                        size="sm"
                      />
                    </td>
                    <td>{p.blockingReason ?? '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {exportedEvidence && (
        <section className="card workspace-panel" aria-labelledby="sbx-export-heading">
          <div className="card-header">
            <h3 id="sbx-export-heading">Exported Sandbox Evidence (JSON)</h3>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setExportedEvidence(null)}>
              Close
            </button>
          </div>
          <pre className="workspace-muted">{exportedEvidence}</pre>
        </section>
      )}
    </div>
  );
}
