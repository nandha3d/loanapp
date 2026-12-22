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
import {
  NIDHI_CUSTOMER_COMPANY_SETUP_PATH,
  NIDHI_CUSTOMER_PHASE5_API_PATH,
  NIDHI_CUSTOMER_SANDBOX_PATH,
} from '@/lib/nidhi/edition';
import type { getPhase5SetupOverview } from '@/lib/nidhi/phase5Setup';

type Phase5Overview = Awaited<ReturnType<typeof getPhase5SetupOverview>>;
type Phase5Tab = 'readiness' | 'evidence' | 'blockers' | 'release' | 'uat' | 'support';

function appendQuery(base: string, scopeQuery?: string): string {
  if (!scopeQuery) return base;
  const clean = scopeQuery.startsWith('?') ? scopeQuery.slice(1) : scopeQuery;
  return base.includes('?') ? `${base}&${clean}` : `${base}?${clean}`;
}

function resolveTab(raw?: string | null): Phase5Tab {
  if (raw === 'evidence' || raw === 'blockers' || raw === 'release' || raw === 'uat' || raw === 'support') {
    return raw;
  }
  return 'readiness';
}

function gateTone(state: string): 'success' | 'warning' | 'danger' | 'neutral' {
  if (state === 'EFFECTIVE') return 'success';
  if (state === 'PENDING' || state === 'DRAFT' || state === 'FUTURE' || state === 'REVIEWED_NA') return 'warning';
  if (state === 'HELD' || state === 'MISSING' || state === 'EXPIRED') return 'danger';
  return 'neutral';
}

export default function Phase5CompanySetupClient({
  copy,
  activeBranchId,
  scopeQuery,
  initialData,
  initialTab,
}: {
  copy: typeof en.nidhi;
  activeBranchId: string;
  scopeQuery?: string;
  initialData: Phase5Overview;
  initialTab?: string | null;
}) {
  const hydrated = useSyncExternalStore(() => () => {}, () => true, () => false);

  const [data, setData] = useState<Phase5Overview>(initialData);
  const urlTab = resolveTab(initialTab);
  const [lastUrlTab, setLastUrlTab] = useState<Phase5Tab>(urlTab);
  const [tab, setTab] = useState<Phase5Tab>(urlTab);
  if (urlTab !== lastUrlTab) {
    setLastUrlTab(urlTab);
    setTab(urlTab);
  }
  function switchTab(next: Phase5Tab) {
    setTab(next);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('phase', '5');
      url.searchParams.set('tab', next);
      window.history.replaceState(null, '', url.pathname + url.search);
    }
  }
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger' | 'warning'; message: string } | null>(null);

  const [manifestCode, setManifestCode] = useState(`SBX-REL-${initialData.branchId.slice(0, 8).toUpperCase()}`);
  const [hostedSha, setHostedSha] = useState('');
  const [hostedMig, setHostedMig] = useState('');
  const [revokeReason, setRevokeReason] = useState('Policy revision updated');

  const [uatCriterion, setUatCriterion] = useState('P5-14-AC01A');
  const [uatJourney, setUatJourney] = useState('J01');
  const [uatAssertion, setUatAssertion] = useState('All 13 gates reflect real observed/required values without false green');
  const [uatActual, setUatActual] = useState('Verified 13 operational readiness gates and operation matrix');

  async function refreshOverview() {
    const res = await fetch(`${NIDHI_CUSTOMER_PHASE5_API_PATH}?branch=${encodeURIComponent(activeBranchId)}`, {
      headers: { 'x-branch-id': activeBranchId },
    });
    const json = await res.json();
    if (res.ok && json?.data) {
      setData(json.data as Phase5Overview);
    }
  }

  async function submitPhase5Action(action: string, payload: Record<string, unknown>) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(NIDHI_CUSTOMER_PHASE5_API_PATH, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-branch-id': activeBranchId,
        },
        body: JSON.stringify({ action, ...payload }),
      });
      const json = await res.json();
      if (!res.ok || json?.error) {
        setNotice({ tone: 'danger', message: json?.error ?? copy.ph5ActionFailed });
      } else {
        setNotice({ tone: 'success', message: `${copy.ph5ActionSuccess}: ${action}` });
        await refreshOverview();
      }
    } catch {
      setNotice({ tone: 'danger', message: copy.ph5ActionFailed });
    } finally {
      setBusy(false);
    }
  }

  async function handleDraftManifest(e: FormEvent) {
    e.preventDefault();
    await submitPhase5Action('draftReleaseManifest', {
      manifest: {
        manifestCode,
        branchId: data.branchId,
        businessDate: data.businessDate,
        enabledProducts: ['FD', 'RD', 'SAVINGS', 'LENDING'],
        excludedProducts: [],
        hostedBuildSha: hostedSha.trim() || null,
        hostedMigrationVersion: hostedMig.trim() || null,
      },
    });
  }

  async function handleRecordUat(e: FormEvent) {
    e.preventDefault();
    await submitPhase5Action('recordUatEvidence', {
      evidence: {
        runId: `UAT-UI-${data.businessDate}`,
        criterionId: uatCriterion.trim(),
        journeyCode: uatJourney.trim(),
        phase: uatCriterion.startsWith('P4-') ? 'PHASE4' : 'PHASE5',
        priority: 'P0',
        buildSha: data.buildMeta.defaultBuildSha,
        businessDate: data.businessDate,
        fixtureVersion: 'SBX-V5-FIXTURE',
        actorRoles: 'Maker / Checker / Auditor',
        method: 'AUTOMATED_ASSERTION',
        expectedAssertion: uatAssertion.trim(),
        actualResult: uatActual.trim(),
        requestedStatus: 'PASS',
        artifactPath: 'docs/NidhiCore_Phase5/PHASE5_TEST_EXECUTION_REPORT.html',
      },
    });
  }

  const openBlockersCount = data.blockers.filter((b) => b.status !== 'RESOLVED').length;
  const effectivePct = Math.round((data.metrics.effectiveGates / Math.max(1, data.metrics.totalGates)) * 100);
  const allGatesDone = data.metrics.effectiveGates >= data.metrics.totalGates;
  const hasReleaseApproved = data.manifests.some((m) => m.status === 'APPROVED_SCOPED');
  const hasSupportAlerts = data.supportTriage.heldIntents.length > 0 || data.supportTriage.webhookAlerts.length > 0;

  const metricItems: MetricItem[] = [
    {
      id: 'gates',
      icon: 'fact_check',
      label: 'Effective Gates',
      value: `${data.metrics.effectiveGates} / ${data.metrics.totalGates}`,
      tone: allGatesDone ? 'success' : 'primary',
    },
    {
      id: 'blockers',
      icon: 'warning',
      label: 'Open Blockers',
      value: String(openBlockersCount),
      tone: openBlockersCount > 0 ? 'danger' : 'success',
    },
    {
      id: 'unknowns',
      icon: 'sync_problem',
      label: 'Unknown Intents',
      value: String(data.metrics.pendingIntentsCount),
      tone: data.metrics.pendingIntentsCount > 0 ? 'warning' : 'success',
    },
    {
      id: 'prod',
      icon: 'shield',
      label: 'Environment',
      value: data.productionFinancialExecution ? 'LIVE' : 'SANDBOX',
      tone: data.productionFinancialExecution ? 'success' : 'info',
    },
  ];

  const timelineSteps: StepTimelineItem[] = [
    {
      id: 'readiness',
      label: copy.ph5TabReadiness,
      icon: 'fact_check',
      srOnlyPrefix: 'P5-S01',
      status: tab === 'readiness' ? 'active' : allGatesDone ? 'done' : 'pending',
      done: allGatesDone,
      active: tab === 'readiness',
      onSelect: () => switchTab('readiness'),
    },
    {
      id: 'evidence',
      label: copy.ph5TabEvidence,
      icon: 'verified',
      srOnlyPrefix: 'P5-S02',
      status: tab === 'evidence' ? 'active' : 'done',
      done: true,
      active: tab === 'evidence',
      onSelect: () => switchTab('evidence'),
    },
    {
      id: 'blockers',
      label: copy.ph5TabBlockers,
      icon: 'report_problem',
      srOnlyPrefix: 'P5-S03',
      status: tab === 'blockers' ? 'active' : openBlockersCount > 0 ? 'attention' : 'done',
      done: openBlockersCount === 0,
      active: tab === 'blockers',
      onSelect: () => switchTab('blockers'),
    },
    {
      id: 'release',
      label: copy.ph5TabRelease,
      icon: 'rocket_launch',
      srOnlyPrefix: 'P5-S04',
      status: tab === 'release' ? 'active' : hasReleaseApproved ? 'done' : 'pending',
      done: hasReleaseApproved,
      active: tab === 'release',
      onSelect: () => switchTab('release'),
    },
    {
      id: 'uat',
      label: copy.ph5TabUat,
      icon: 'checklist',
      srOnlyPrefix: 'P5-S05',
      status: tab === 'uat' ? 'active' : data.uatRecords.length > 0 ? 'done' : 'pending',
      done: data.uatRecords.length > 0,
      active: tab === 'uat',
      onSelect: () => switchTab('uat'),
    },
    {
      id: 'support',
      label: copy.ph5TabSupport,
      icon: 'support_agent',
      srOnlyPrefix: 'P5-S24',
      status: tab === 'support' ? 'active' : hasSupportAlerts ? 'attention' : 'done',
      done: !hasSupportAlerts,
      active: tab === 'support',
      onSelect: () => switchTab('support'),
    },
  ];

  function handleSyncBlockers() {
    void submitPhase5Action('evaluateAndSyncBlockers', {
      businessDate: data.businessDate,
      branchId: data.branchId,
    });
  }

  return (
    <div data-phase5-hydrated={hydrated ? '1' : '0'} className="nidhi-setup-shell nidhi-phase5-root">
      <PageHeader
        as="h2"
        variant="hero"
        size="sm"
        title={copy.ph5WorkspaceTitle}
        subtitle={`${copy.ph5WorkspaceSubtitle} · Date: ${data.businessDate}`}
        leading={<DashboardIllustration variant="vault-shield" size="sm" />}
        actions={(
          <div className="ph1-action-row nidhi-setup-hero-actions">
            <ActionButton type="button" variant="primary-pill" size="sm" icon="sync" disabled={busy} onClick={handleSyncBlockers}>
              {copy.ph5SyncBlockersBtn}
            </ActionButton>
            <ActionLink href={appendQuery(NIDHI_CUSTOMER_SANDBOX_PATH, scopeQuery)} variant="outline-pill" size="sm" icon="science">
              {copy.sbxNavTitle}
            </ActionLink>
            <ActionLink href={appendQuery(`${NIDHI_CUSTOMER_COMPANY_SETUP_PATH}?phase=4`, scopeQuery)} variant="outline-pill" size="sm">
              {copy.ph5SwitchProductsBtn}
            </ActionLink>
          </div>
        )}
      />

      {notice && <InlineNotice tone={notice.tone} message={notice.message} />}

      <MetricStrip items={metricItems} variant="wave-compact" size="sm" ariaLabel={copy.ph5WorkspaceTitle} />

      <StepTimeline
        variant="theme-band"
        size="sm"
        tone="primary"
        ariaLabel={copy.ph5WorkspaceTitle}
        steps={timelineSteps}
      />

      <div className="nidhi-setup-layout">
        <div className="nidhi-p5-stack">
          {tab === 'readiness' && (
            <>
              <PanelCard
                variant="elevated"
                size="md"
                icon="fact_check"
                iconTone="primary"
                title="Authoritative 13-Gate Operational Readiness"
              >
                <div className="nidhi-p5-table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Gate</th>
                        <th>State</th>
                        <th>Observed vs Required</th>
                        <th>Owner</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.gates.map((gate) => (
                        <tr key={gate.gateKey}>
                          <td>
                            <strong>{gate.title}</strong>
                            <div className="nidhi-p5-meta">
                              {gate.chapter} · {gate.sourceRef}
                            </div>
                          </td>
                          <td>
                            <StatusBadge status={gate.state} label={gate.state} tone={gateTone(gate.state)} size="sm" />
                          </td>
                          <td>
                            <div>{gate.observedValue}</div>
                            <div className="nidhi-p5-meta">{gate.requiredValue}</div>
                            {gate.reasonCode && (
                              <div className="nidhi-p5-reason">{gate.reasonCode}</div>
                            )}
                          </td>
                          <td>{gate.ownerRole}</td>
                          <td>
                            <Link className="btn btn-secondary btn-sm" href={appendQuery(gate.owningRoute, scopeQuery)}>
                              Open Owning Task
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </PanelCard>

              <PanelCard variant="elevated" size="md" icon="grid_view" iconTone="primary" title={copy.ph5OperationMatrixTitle}>
                <div className="nidhi-p5-table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Operation</th>
                        <th>Status</th>
                        <th>Reason / Servicing Separation</th>
                        <th>Owning Route</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.operationMatrix.map((row) => (
                        <tr key={`${row.product}:${row.operation}`}>
                          <td>{row.product}</td>
                          <td>{row.operation}</td>
                          <td>
                            <StatusBadge
                              status={row.state}
                              label={row.state}
                              tone={row.state === 'ALLOWED' ? 'success' : row.state === 'REVIEWED_NA' ? 'warning' : 'danger'}
                              size="sm"
                            />
                          </td>
                          <td>
                            {row.reasonCode ?? 'Permitted under current scoped policy & period'}
                            {row.historicServicingUnaffected ? ' (Existing servicing preserved during new-business hold)' : ''}
                          </td>
                          <td>
                            <Link href={appendQuery(row.owningRoute, scopeQuery)}>{row.owningRoute}</Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </PanelCard>
            </>
          )}

          {tab === 'evidence' && (
            <PanelCard variant="elevated" size="md" icon="verified" iconTone="primary" title={copy.ph5RdParityTitle}>
              <p className="nidhi-p5-note">{data.rdComparatorParity.summaryNote}</p>
              <div className="nidhi-p5-table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Tenure (M)</th>
                      <th>Method</th>
                      <th>Source Target</th>
                      <th>Engine Equal-Month</th>
                      <th>Source Minus Engine</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.rdComparatorParity.equalMonthVectors.map((v) => (
                      <tr key={v.months}>
                        <td>{v.months}m</td>
                        <td>{v.method}</td>
                        <td>INR {v.sourceMaturity}</td>
                        <td>INR {v.engineCalculatedMaturity}</td>
                        <td>+{v.varianceSourceMinusEngine}</td>
                      </tr>
                    ))}
                    <tr>
                      <td>12m (RD-V2)</td>
                      <td>{data.rdComparatorParity.actual365ReferenceVector.method}</td>
                      <td>INR {data.rdComparatorParity.actual365ReferenceVector.maturityAmount}</td>
                      <td>Separate day-count basis</td>
                      <td>Comparable: false</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </PanelCard>
          )}

          {tab === 'blockers' && (
            <PanelCard variant="elevated" size="md" icon="report_problem" iconTone={openBlockersCount > 0 ? 'danger' : 'success'} title="Scoped Operational Blocker Queue">
              {data.blockers.length === 0 ? (
                <p className="nidhi-p5-note">{copy.ph5NoRecords}</p>
              ) : (
                <div className="nidhi-p5-table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Code</th>
                        <th>Severity</th>
                        <th>Status</th>
                        <th>Observed vs Required</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.blockers.map((b) => (
                        <tr key={b.id}>
                          <td>
                            <strong>{b.blockerCode}</strong>
                            <div className="nidhi-p5-meta">
                              {b.category} · {b.operationScope} · {b.ownerRole}
                            </div>
                          </td>
                          <td><StatusBadge status={b.severity} label={b.severity} tone={b.severity === 'CRITICAL' ? 'danger' : 'warning'} size="sm" /></td>
                          <td><StatusBadge status={b.status} label={b.status} tone={b.status === 'RESOLVED' ? 'success' : 'danger'} size="sm" /></td>
                          <td>
                            <div>{b.observedValue}</div>
                            <div className="nidhi-p5-meta">{b.requiredValue}</div>
                          </td>
                          <td>
                            <div className="nidhi-p5-actions">
                              <Link className="btn btn-secondary btn-sm" href={appendQuery(b.owningRoute, scopeQuery)}>
                                Remediate
                              </Link>
                              {b.status !== 'RESOLVED' && (
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  disabled={busy}
                                  onClick={() => void submitPhase5Action('attemptManualBlockerClose', { blockerId: b.id })}
                                >
                                  Verify Close Guard
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </PanelCard>
          )}

          {tab === 'release' && (
            <>
              <PanelCard variant="elevated" size="md" icon="rocket_launch" iconTone="primary" title={`${copy.ph5HostedParityTitle} & Sandbox Release Decision`}>
                <p className="nidhi-p5-note">
                  Build SHA: <code>{data.buildMeta.defaultBuildSha}</code> · Migration: <code>{data.buildMeta.migrationVersion}</code> · Trial Balanced:{' '}
                  <strong>{data.metrics.trialBalanced ? 'YES' : 'NO'}</strong>
                </p>
                <form onSubmit={handleDraftManifest} className="nidhi-p5-form-grid">
                  <label className="workspace-field">
                    <span>Manifest Code</span>
                    <input className="form-control" value={manifestCode} onChange={(e) => setManifestCode(e.target.value)} required />
                  </label>
                  <label className="workspace-field">
                    <span>Hosted Build SHA (optional)</span>
                    <input className="form-control" value={hostedSha} onChange={(e) => setHostedSha(e.target.value)} placeholder="Leave blank for LOCAL_ONLY" />
                  </label>
                  <label className="workspace-field">
                    <span>Hosted Migration Version (optional)</span>
                    <input className="form-control" value={hostedMig} onChange={(e) => setHostedMig(e.target.value)} placeholder={data.buildMeta.migrationVersion} />
                  </label>
                  <div className="nidhi-p5-form-submit">
                    <button type="submit" className="btn btn-primary" disabled={busy}>
                      {copy.ph5DraftManifestBtn}
                    </button>
                  </div>
                </form>
                <div className="nidhi-p5-table-wrap nidhi-p5-spacer">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Manifest</th>
                        <th>Status</th>
                        <th>Hosted Parity</th>
                        <th>Prod Auth</th>
                        <th>Digest</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.manifests.map((m) => (
                        <tr key={m.id}>
                          <td>{m.manifestCode} (rev {m.revision})</td>
                          <td><StatusBadge status={m.status} label={m.status} tone={m.status === 'APPROVED_SCOPED' ? 'success' : m.status === 'REVOKED' || m.status === 'HOLD' ? 'danger' : 'warning'} size="sm" /></td>
                          <td>{m.hostedParityStatus}</td>
                          <td>{m.productionAuthorized ? 'LIVE' : 'SANDBOX'}</td>
                          <td><code>{m.digest.slice(0, 12)}...</code></td>
                          <td>
                            <div className="nidhi-p5-actions">
                              {m.status === 'DRAFT' && (
                                <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => void submitPhase5Action('submitReleaseManifest', { manifestId: m.id })}>
                                  {copy.ph5SubmitManifestBtn}
                                </button>
                              )}
                              {m.status === 'SUBMITTED' && (
                                <>
                                  <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => void submitPhase5Action('reviewReleaseManifest', { manifestId: m.id, decision: 'APPROVE_SCOPED' })}>
                                    {copy.ph5ApproveManifestBtn}
                                  </button>
                                  <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => void submitPhase5Action('reviewReleaseManifest', { manifestId: m.id, decision: 'HOLD', reason: 'Held during review' })}>
                                    {copy.ph5HoldManifestBtn}
                                  </button>
                                </>
                              )}
                              {m.status === 'APPROVED_SCOPED' && (
                                <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => void submitPhase5Action('revokeReleaseManifest', { manifestId: m.id, reason: revokeReason })}>
                                  {copy.ph5RevokeManifestBtn}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="nidhi-p5-spacer">
                  <label className="workspace-field">
                    <span>Revocation Reason</span>
                    <input className="form-control" value={revokeReason} onChange={(e) => setRevokeReason(e.target.value)} />
                  </label>
                </div>
              </PanelCard>

              <PanelCard variant="elevated" size="md" icon="shield" iconTone="warning" title={copy.sbxProdReadinessTitle}>
                <div className="nidhi-p5-table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Prerequisite</th>
                        <th>Ready</th>
                        <th>Detail</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.prodReadiness.prerequisites.map((p) => (
                        <tr key={p.key}>
                          <td><code>{p.key}</code></td>
                          <td><StatusBadge status={p.satisfied ? 'ACTIVE' : 'HELD'} label={p.satisfied ? 'SATISFIED' : 'BLOCKED'} tone={p.satisfied ? 'success' : 'danger'} size="sm" /></td>
                          <td>{p.blockingReason ?? p.label}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </PanelCard>
            </>
          )}

          {tab === 'uat' && (
            <PanelCard variant="elevated" size="md" icon="checklist" iconTone="primary" title="Append-Only UAT Evidence Register">
              <form onSubmit={handleRecordUat} className="nidhi-p5-form-grid nidhi-p5-spacer-bottom">
                <label className="workspace-field">
                  <span>Criterion ID</span>
                  <input className="form-control" value={uatCriterion} onChange={(e) => setUatCriterion(e.target.value)} required />
                </label>
                <label className="workspace-field">
                  <span>Journey</span>
                  <input className="form-control" value={uatJourney} onChange={(e) => setUatJourney(e.target.value)} required />
                </label>
                <label className="workspace-field">
                  <span>Expected Assertion</span>
                  <input className="form-control" value={uatAssertion} onChange={(e) => setUatAssertion(e.target.value)} required />
                </label>
                <label className="workspace-field">
                  <span>Observed Result</span>
                  <input className="form-control" value={uatActual} onChange={(e) => setUatActual(e.target.value)} required />
                </label>
                <div className="nidhi-p5-form-submit">
                  <button type="submit" className="btn btn-primary" disabled={busy}>Record Verified Evidence</button>
                </div>
              </form>
              <div className="nidhi-p5-table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Criterion</th>
                      <th>Journey</th>
                      <th>Method</th>
                      <th>Status</th>
                      <th>Digest</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.uatRecords.map((u) => (
                      <tr key={u.id}>
                        <td><code>{u.criterionId}</code></td>
                        <td>{u.journeyCode}</td>
                        <td>{u.method}</td>
                        <td><StatusBadge status={u.status} label={u.status} tone={u.status === 'PASS' ? 'success' : u.status === 'FAIL' || u.status === 'BLOCKED' ? 'danger' : 'warning'} size="sm" /></td>
                        <td><code>{u.artifactDigest.slice(0, 12)}...</code></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </PanelCard>
          )}

          {tab === 'support' && (
            <>
              <PanelCard variant="elevated" size="md" icon="sync_problem" iconTone={data.supportTriage.heldIntents.length > 0 ? 'warning' : 'success'} title={copy.ph5SupportIntentsTitle}>
                {data.supportTriage.heldIntents.length === 0 ? (
                  <p className="nidhi-p5-note">{copy.ph5NoRecords}</p>
                ) : (
                  <div className="nidhi-p5-table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Provider Ref</th>
                          <th>Product / Op</th>
                          <th>Amount</th>
                          <th>Status</th>
                          <th>Mode</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.supportTriage.heldIntents.map((intent) => (
                          <tr key={intent.id}>
                            <td><code>{intent.providerIntentRef}</code></td>
                            <td>{intent.productKind} · {intent.operationType}</td>
                            <td>INR {intent.amount}</td>
                            <td><StatusBadge status={intent.status} label={intent.status} tone="warning" size="sm" /></td>
                            <td>{intent.executionMode}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </PanelCard>

              <PanelCard variant="elevated" size="md" icon="webhook" iconTone={data.supportTriage.webhookAlerts.length > 0 ? 'danger' : 'success'} title={copy.ph5SupportWebhooksTitle}>
                {data.supportTriage.webhookAlerts.length === 0 ? (
                  <p className="nidhi-p5-note">{copy.ph5NoRecords}</p>
                ) : (
                  <div className="nidhi-p5-table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Event ID</th>
                          <th>Intent Ref</th>
                          <th>Processing</th>
                          <th>Reason</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.supportTriage.webhookAlerts.map((w) => (
                          <tr key={w.id}>
                            <td><code>{w.providerEventId}</code></td>
                            <td><code>{w.providerIntentRef}</code></td>
                            <td><StatusBadge status={w.processingStatus} label={w.processingStatus} tone="danger" size="sm" /></td>
                            <td>{w.rejectionReason ?? '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </PanelCard>
            </>
          )}
        </div>

        <PanelCard
          variant="summary-cap"
          size="md"
          icon="verified"
          title={copy.ph5SummaryTitle}
          subtitle={`${data.metrics.effectiveGates} ${copy.ph1SummaryOfLabel} ${data.metrics.totalGates} Gates Effective`}
        >
          <div className="nidhi-onboarding-sidebar-card">
            <div className="nidhi-onboarding-sidebar-card__hero">
              <ProgressCircle
                value={effectivePct}
                label={`${data.metrics.effectiveGates} ${copy.ph1SummaryOfLabel} ${data.metrics.totalGates}`}
                sublabel={copy.ph5TabReadiness}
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
                        {isDone ? 'check_circle' : isActive ? 'radio_button_checked' : step.status === 'attention' ? 'error' : 'radio_button_unchecked'}
                      </span>
                      <span>{step.label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>

            <div className="nidhi-onboarding-help-box">
              <div className="nidhi-onboarding-help-box__head">
                <span className="material-icons-outlined" aria-hidden="true">sync</span>
                <span>{copy.ph5SyncBlockersBtn}</span>
              </div>
              <p>{copy.ph5QuickTipsBody}</p>
              <ActionButton type="button" variant="outline-pill" size="sm" icon="sync" disabled={busy} onClick={handleSyncBlockers}>
                {copy.ph5SyncBlockersBtn}
              </ActionButton>
            </div>
          </div>
        </PanelCard>
      </div>

      <PanelCard variant="tip-wave" size="sm" icon="lightbulb" iconTone="warning" title={copy.ph5QuickTipsTitle}>
        <p className="nidhi-setup-overview-tip">{copy.ph5QuickTipsBody}</p>
      </PanelCard>
    </div>
  );
}
