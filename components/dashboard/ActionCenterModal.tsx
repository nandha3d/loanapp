'use client';

import { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import Link from '@/components/layout/DashboardLink';

interface ActionCenterData {
  generatedAt: string;
  todayTargetDue: number;
  todayDueCount: number;
  todayCollected: number;
  todayReceiptsCount: number;
  overdueLoansCount: number;
  pendingApprovalsCount: number;
  unreconciledRunsCount: number;
  pendingKycCount: number;
}

const DISMISS_KEY = 'zolofund_action_center_dismissed';

export default function ActionCenterModal() {
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<ActionCenterData | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/dashboard/action-center', { credentials: 'same-origin' });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to load metrics');
      setData(json.data);
    } catch (e: any) {
      setError(e?.message || 'Unable to load Action Center');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setMounted(true);
    const today = new Date().toISOString().slice(0, 10);
    if (localStorage.getItem(DISMISS_KEY) !== today) {
      setOpen(true);
      void load();
    }
  }, [load]);

  const dismissToday = () => {
    const today = new Date().toISOString().slice(0, 10);
    localStorage.setItem(DISMISS_KEY, today);
    setOpen(false);
  };

  if (!mounted) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => { setOpen(true); void load(); }}
        className="btn btn-ghost btn-sm"
        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
      >
        <span className="material-icons-outlined" style={{ fontSize: '18px' }}>task_alt</span>
        Today’s Action Center
      </button>

      {open && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Today's Operations Action Center"
          onClick={() => setOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9998,
            background: 'rgba(15, 23, 42, 0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '640px',
              background: 'var(--surface)',
              color: 'var(--text)',
              borderRadius: '18px',
              border: '1px solid var(--border)',
              boxShadow: '0 22px 48px rgba(0,0,0,0.2)',
              overflow: 'hidden',
            }}
          >
            <div style={{
              padding: '18px 22px',
              background: 'linear-gradient(135deg, var(--primary-dark), var(--primary))',
              color: '#ffffff',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>Today’s Operations &amp; Collection Center</h3>
                <div style={{ fontSize: '0.78rem', opacity: 0.88 }}>Live server-computed branch summary</div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close action center"
                style={{ background: 'none', border: 'none', color: '#ffffff', cursor: 'pointer' }}
              >
                <span className="material-icons-outlined">close</span>
              </button>
            </div>

            <div style={{ padding: '20px 22px' }}>
              {loading && (
                <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-secondary)' }}>Loading live metrics…</div>
              )}
              {!loading && error && (
                <div style={{ padding: '18px', textAlign: 'center', color: 'var(--danger)' }}>
                  <div>{error}</div>
                  <button type="button" onClick={() => void load()} className="btn btn-sm" style={{ marginTop: '10px' }}>
                    Retry
                  </button>
                </div>
              )}
              {!loading && !error && data && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px' }}>
                  {[
                    { label: 'Target Due Today', value: `₹${Math.round(data.todayTargetDue).toLocaleString('en-IN')}`, sub: `${data.todayDueCount} instalments`, href: '/collection' },
                    { label: 'Collected Today', value: `₹${Math.round(data.todayCollected).toLocaleString('en-IN')}`, sub: `${data.todayReceiptsCount} receipts`, href: '/collection' },
                    { label: 'Overdue Accounts', value: String(data.overdueLoansCount), sub: 'Review follow-ups', href: '/loans?status=overdue' },
                    { label: 'Pending Approvals', value: String(data.pendingApprovalsCount), sub: 'Maker-checker queue', href: '/approvals' },
                    { label: 'Open Collection Runs', value: String(data.unreconciledRunsCount), sub: 'Needs close/reconcile', href: '/collection/runs' },
                    { label: 'KYC Queue', value: String(data.pendingKycCount), sub: 'Awaiting review', href: '/kyc-review' },
                  ].map((item) => (
                    <Link
                      key={item.label}
                      href={item.href}
                      onClick={() => setOpen(false)}
                      style={{
                        display: 'block',
                        padding: '12px 14px',
                        borderRadius: '12px',
                        border: '1px solid var(--border)',
                        background: 'var(--bg)',
                        textDecoration: 'none',
                        color: 'var(--text)',
                      }}
                    >
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600 }}>{item.label}</div>
                      <div style={{ fontSize: '1.25rem', fontWeight: 800, marginTop: '4px', color: 'var(--primary-dark)' }}>{item.value}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '2px' }}>{item.sub}</div>
                    </Link>
                  ))}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '18px' }}>
                <button type="button" onClick={dismissToday} className="btn btn-ghost btn-sm">Dismiss for Today</button>
                <button type="button" onClick={() => setOpen(false)} className="btn btn-primary btn-sm">Continue to Dashboard</button>
              </div>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
