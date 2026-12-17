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
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    setHydrated(true);
  }, []);

  const [data, setData] = useState<Phase5Overview>(initialData);
  const [tab, setTab] = useState<Phase5Tab>(resolveTab(initialTab));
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

  const metricItems: MetricItem[] = [
    {
      id: 'gates',
      icon: 'fact_check',
      label: 'Effective Gates',
      value: `${data.metrics.effectiveGates} / ${data.metrics.totalGates}`,
    },
    {
      id: 'blockers',
      icon: 'warning',
      label: 'Open Blockers',
      value: String(data.blockers.filter((b) => b.status !== 'RESOLVED').length),
    },
    {
      id: 'unknowns',
      icon: 'sync_problem',
      label: 'Unknown Intents',
      value: String(data.metrics.pendingIntentsCount),
    },
    {
      id: 'prod',
      icon: 'shield',
      label: 'Production Exec',
      value: data.productionFinancialExecution ? 'ENABLED' : 'NO-GO',
    },
  ];

  const tabs = [
    { id: 'readiness', label: copy.ph5TabReadiness },
    { id: 'evidence', label: copy.ph5TabEvidence },
    { id: 'blockers', label: copy.ph5TabBlockers },
    { id: 'release', label: copy.ph5TabRelease },
    { id: 'uat', label: copy.ph5TabUat },
    { id: 'support', label: copy.ph5TabSupport },
  ];

  return (
    <div data-phase5-hydrated={hydrated ? '1' : '0'} className="nidhi-phase5-root" style={{ display: 'grid', gap: '1rem' }}>
      <PageHeader
        title={copy.ph5WorkspaceTitle}
        subtitle={`${copy.ph5WorkspaceSubtitle} · Branch: ${data.branchId} · Date: ${data.businessDate}`}
        actions={
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={() =>
                submitPhase5Action('evaluateAndSyncBlockers', {
                  businessDate: data.businessDate,
                  branchId: data.branchId,
                })
              }
            >
              {copy.ph5SyncBlockersBtn}
            </button>
            <Link className="btn btn-secondary" href={appendQuery(NIDHI_CUSTOMER_SANDBOX_PATH, scopeQuery)}>
              {copy.sbxNavTitle}
            </Link>
            <Link className="btn btn-secondary" href={appendQuery(`${NIDHI_CUSTOMER_COMPANY_SETUP_PATH}?phase=4`, scopeQuery)}>
              Phase 4 Setup
            </Link>
          </div>
        }
      />

      <InlineNotice tone="warning" message={copy.ph5ProdNoGoBanner} />

      {notice && <InlineNotice tone={notice.tone} message={notice.message} />}

      <MetricStrip items={metricItems} ariaLabel={copy.ph5WorkspaceTitle} />

      <SectionTabs ariaLabel={copy.ph5WorkspaceTitle} tabs={tabs} activeTab={tab} onChange={(id) => setTab(id as Phase5Tab)} />

      {tab === 'readiness' && (
        <div style={{ display: 'grid', gap: '1rem', gridTemplateColumns: 'minmax(0, 1fr)' }}>
          <section className="card" style={{ padding: '1rem' }}>
            <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>P5-S01 · Authoritative 13-Gate Operational Readiness</h2>
            <div style={{ overflowX: 'auto' }}>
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
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                          {gate.chapter} · {gate.screenId} · {gate.sourceRef}
                        </div>
                      </td>
                      <td>
                        <StatusBadge status={gate.state} label={gate.state} tone={gateTone(gate.state)} />
                      </td>
                      <td>
                        <div>{gate.observedValue}</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{gate.requiredValue}</div>
                        {gate.reasonCode && (
                          <div style={{ fontSize: '0.76rem', color: 'var(--danger)' }}>{gate.reasonCode}</div>
                        )}
                      </td>
                      <td>{gate.ownerRole}</td>
                      <td>
                        <Link className="btn btn-secondary" href={appendQuery(gate.owningRoute, scopeQuery)}>
                          Open Owning Task
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="card" style={{ padding: '1rem' }}>
            <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>{copy.ph5OperationMatrixTitle}</h2>
            <div style={{ overflowX: 'auto' }}>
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
          </section>
        </div>
      )}

      {tab === 'evidence' && (
        <div style={{ display: 'grid', gap: '1rem', gridTemplateColumns: 'minmax(0, 1fr)' }}>
          <section className="card" style={{ padding: '1rem' }}>
            <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>{copy.ph5RdParityTitle}</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>{data.rdComparatorParity.summaryNote}</p>
            <div style={{ overflowX: 'auto' }}>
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
          </section>
        </div>
      )}

      {tab === 'blockers' && (
        <section className="card" style={{ padding: '1rem' }}>
          <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>P5-S03 · Scoped Operational Blocker Queue</h2>
          {data.blockers.length === 0 ? (
            <p style={{ color: 'var(--text-secondary)' }}>{copy.ph5NoRecords}</p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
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
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                          {b.category} · {b.operationScope} · {b.ownerRole}
                        </div>
                      </td>
                      <td><StatusBadge status={b.severity} label={b.severity} tone={b.severity === 'CRITICAL' ? 'danger' : 'warning'} /></td>
                      <td><StatusBadge status={b.status} label={b.status} tone={b.status === 'RESOLVED' ? 'success' : 'danger'} /></td>
                      <td>
                        <div>{b.observedValue}</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{b.requiredValue}</div>
                      </td>
                      <td style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                        <Link className="btn btn-secondary" href={appendQuery(b.owningRoute, scopeQuery)}>
                          Remediate
                        </Link>
                        {b.status !== 'RESOLVED' && (
                          <button
                            type="button"
                            className="btn btn-secondary"
                            disabled={busy}
                            onClick={() => submitPhase5Action('attemptManualBlockerClose', { blockerId: b.id })}
                          >
                            Verify Close Guard
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === 'release' && (
        <div style={{ display: 'grid', gap: '1rem', gridTemplateColumns: 'minmax(0, 1fr)' }}>
          <section className="card" style={{ padding: '1rem' }}>
            <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>{copy.ph5HostedParityTitle} &amp; Sandbox Release Decision</h2>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              Build SHA: <code>{data.buildMeta.defaultBuildSha}</code> · Migration: <code>{data.buildMeta.migrationVersion}</code> · Trial Balanced:{' '}
              <strong>{data.metrics.trialBalanced ? 'YES' : 'NO'}</strong>
            </p>
            <form onSubmit={handleDraftManifest} style={{ display: 'grid', gap: '0.75rem', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))' }}>
              <label>
                Manifest Code
                <input className="form-control" value={manifestCode} onChange={(e) => setManifestCode(e.target.value)} required />
              </label>
              <label>
                Hosted Build SHA (optional)
                <input className="form-control" value={hostedSha} onChange={(e) => setHostedSha(e.target.value)} placeholder="Leave blank for LOCAL_ONLY" />
              </label>
              <label>
                Hosted Migration Version (optional)
                <input className="form-control" value={hostedMig} onChange={(e) => setHostedMig(e.target.value)} placeholder={data.buildMeta.migrationVersion} />
              </label>
              <div style={{ display: 'flex', alignItems: 'end' }}>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {copy.ph5DraftManifestBtn}
                </button>
              </div>
            </form>
            <div style={{ marginTop: '1rem', overflowX: 'auto' }}>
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
                      <td><StatusBadge status={m.status} label={m.status} tone={m.status === 'APPROVED_SCOPED' ? 'success' : m.status === 'REVOKED' || m.status === 'HOLD' ? 'danger' : 'warning'} /></td>
                      <td>{m.hostedParityStatus}</td>
                      <td>{m.productionAuthorized ? 'ENABLED' : 'FALSE (NO-GO)'}</td>
                      <td><code>{m.digest.slice(0, 12)}...</code></td>
                      <td style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                        {m.status === 'DRAFT' && (
                          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => submitPhase5Action('submitReleaseManifest', { manifestId: m.id })}>
                            {copy.ph5SubmitManifestBtn}
                          </button>
                        )}
                        {m.status === 'SUBMITTED' && (
                          <>
                            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => submitPhase5Action('reviewReleaseManifest', { manifestId: m.id, decision: 'APPROVE_SCOPED' })}>
                              {copy.ph5ApproveManifestBtn}
                            </button>
                            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => submitPhase5Action('reviewReleaseManifest', { manifestId: m.id, decision: 'HOLD', reason: 'Held during review' })}>
                              {copy.ph5HoldManifestBtn}
                            </button>
                          </>
                        )}
                        {m.status === 'APPROVED_SCOPED' && (
                          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => submitPhase5Action('revokeReleaseManifest', { manifestId: m.id, reason: revokeReason })}>
                            {copy.ph5RevokeManifestBtn}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ marginTop: '0.75rem' }}>
              <label style={{ fontSize: '0.84rem' }}>
                Revocation Reason
                <input className="form-control" value={revokeReason} onChange={(e) => setRevokeReason(e.target.value)} />
              </label>
            </div>
          </section>

          <section className="card" style={{ padding: '1rem' }}>
            <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>{copy.sbxProdReadinessTitle}</h2>
            <div style={{ overflowX: 'auto' }}>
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
                      <td><StatusBadge status={p.satisfied ? 'ACTIVE' : 'HELD'} label={p.satisfied ? 'SATISFIED' : 'BLOCKED'} tone={p.satisfied ? 'success' : 'danger'} /></td>
                      <td>{p.blockingReason ?? p.label}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {tab === 'uat' && (
        <section className="card" style={{ padding: '1rem' }}>
          <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>P5-S05 · Append-Only UAT Evidence Register</h2>
          <form onSubmit={handleRecordUat} style={{ display: 'grid', gap: '0.75rem', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', marginBottom: '1rem' }}>
            <label>
              Criterion ID
              <input className="form-control" value={uatCriterion} onChange={(e) => setUatCriterion(e.target.value)} required />
            </label>
            <label>
              Journey
              <input className="form-control" value={uatJourney} onChange={(e) => setUatJourney(e.target.value)} required />
            </label>
            <label>
              Expected Assertion
              <input className="form-control" value={uatAssertion} onChange={(e) => setUatAssertion(e.target.value)} required />
            </label>
            <label>
              Observed Result
              <input className="form-control" value={uatActual} onChange={(e) => setUatActual(e.target.value)} required />
            </label>
            <div style={{ display: 'flex', alignItems: 'end' }}>
              <button type="submit" className="btn btn-primary" disabled={busy}>Record Verified Evidence</button>
            </div>
          </form>
          <div style={{ overflowX: 'auto' }}>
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
                    <td><StatusBadge status={u.status} label={u.status} tone={u.status === 'PASS' ? 'success' : u.status === 'FAIL' || u.status === 'BLOCKED' ? 'danger' : 'warning'} /></td>
                    <td><code>{u.artifactDigest.slice(0, 12)}...</code></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'support' && (
        <div style={{ display: 'grid', gap: '1rem', gridTemplateColumns: 'minmax(0, 1fr)' }}>
          <section className="card" style={{ padding: '1rem' }}>
            <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>{copy.ph5SupportIntentsTitle}</h2>
            {data.supportTriage.heldIntents.length === 0 ? (
              <p style={{ color: 'var(--text-secondary)' }}>{copy.ph5NoRecords}</p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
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
                        <td><StatusBadge status={intent.status} label={intent.status} tone="warning" /></td>
                        <td>{intent.executionMode}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="card" style={{ padding: '1rem' }}>
            <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>{copy.ph5SupportWebhooksTitle}</h2>
            {data.supportTriage.webhookAlerts.length === 0 ? (
              <p style={{ color: 'var(--text-secondary)' }}>{copy.ph5NoRecords}</p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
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
                        <td><StatusBadge status={w.processingStatus} label={w.processingStatus} tone="danger" /></td>
                        <td>{w.rejectionReason ?? '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
