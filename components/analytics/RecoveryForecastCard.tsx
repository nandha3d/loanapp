'use client';

import { useEffect, useState } from 'react';
import type { RecoveryForecastOutput } from '@/lib/analytics/recoveryForecast';

export default function RecoveryForecastCard() {
  const [data, setData] = useState<(RecoveryForecastOutput & { generatedAt: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch('/api/v1/analytics/forecast', { credentials: 'same-origin' })
      .then((r) => r.json().then((j) => ({ ok: r.ok, j })))
      .then(({ ok, j }) => {
        if (!active) return;
        if (!ok) throw new Error(j?.error || 'Forecast failed');
        setData(j.data);
      })
      .catch((e) => { if (active) setError(e?.message || 'Unable to load forecast'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  if (loading) return <div className="card" style={{ padding: '18px', color: 'var(--text-secondary)' }}>Loading 30-day recovery forecast…</div>;
  if (error || !data) return <div className="card" style={{ padding: '18px', color: 'var(--danger)' }}>{error || 'No forecast data'}</div>;

  const totalBorrowers = data.probabilityRadar.high + data.probabilityRadar.medium + data.probabilityRadar.low;
  const pct = (n: number) => (totalBorrowers > 0 ? Math.round((n / totalBorrowers) * 100) : 0);

  return (
    <div className="card" style={{ padding: '18px 20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700 }}>30-Day Calibrated Recovery Forecast &amp; Probability Radar</h3>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
            Scheduled Due: ₹{Math.round(data.totalScheduled30d).toLocaleString('en-IN')}
            {!data.insufficientData && data.historicalRecoveryRate !== null && ` · Historical 90d Rate: ${(data.historicalRecoveryRate * 100).toFixed(1)}%`}
          </div>
        </div>
        <span style={{
          padding: '3px 10px',
          borderRadius: '999px',
          fontSize: '0.72rem',
          fontWeight: 700,
          border: '1px solid var(--border)',
          background: data.insufficientData ? 'var(--bg)' : 'var(--primary-tint)',
          color: data.insufficientData ? 'var(--text-secondary)' : 'var(--primary-dark)',
        }}>
          {data.insufficientData ? `Insufficient Data (${data.observedSamples}/${data.minSampleFloor})` : `Calibrated (${data.observedSamples} samples)`}
        </span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '10px', marginBottom: '16px' }}>
        {data.weeks.map((w) => (
          <div key={w.week} style={{ padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg)' }}>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600 }}>{w.label}</div>
            <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text)', marginTop: '3px' }}>
              {w.projectedRecovery === null ? '—' : `₹${Math.round(w.projectedRecovery).toLocaleString('en-IN')}`}
            </div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>Due: ₹{Math.round(w.scheduledDue).toLocaleString('en-IN')}</div>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px' }}>
        {[
          { label: 'High (≥80%)', count: data.probabilityRadar.high, color: 'var(--success)' },
          { label: 'Medium (40–79%)', count: data.probabilityRadar.medium, color: 'var(--warning)' },
          { label: 'Low (<40%)', count: data.probabilityRadar.low, color: 'var(--danger)' },
        ].map((t) => (
          <div key={t.label} style={{ padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--border)' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>{t.label}</div>
            <div style={{ fontSize: '1.15rem', fontWeight: 800, color: t.color }}>{t.count}</div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>{pct(t.count)}% of active loans</div>
          </div>
        ))}
      </div>
    </div>
  );
}
