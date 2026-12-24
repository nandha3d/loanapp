'use client';

import { useState } from 'react';
import { createPortal } from 'react-dom';
import type { RouteSplitPreview } from '@/lib/routes/split';

interface SimpleRoute { id: string; name: string; }
interface SimpleCustomer { id: string; name: string; customerCode: string; }

export default function RouteSplitWizardModal({
  routes,
  customersByRoute,
  onCompleted,
}: {
  routes: SimpleRoute[];
  customersByRoute: Record<string, SimpleCustomer[]>;
  onCompleted?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [sourceRouteId, setSourceRouteId] = useState(routes[0]?.id || '');
  const [targetRouteId, setTargetRouteId] = useState('');
  const [newRouteName, setNewRouteName] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [reason, setReason] = useState('');
  const [preview, setPreview] = useState<RouteSplitPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const sourceCustomers = customersByRoute[sourceRouteId] || [];

  const toggle = (id: string) => {
    setPreview(null);
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const run = async (mode: 'preview' | 'execute') => {
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const res = await fetch('/api/v1/routes/split', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          sourceRouteId,
          targetRouteId: targetRouteId || null,
          newTargetRouteName: !targetRouteId ? newRouteName : null,
          customerIds: selectedIds,
          reason,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Request failed');
      if (mode === 'preview') {
        setPreview(json.data);
      } else {
        setMsg(`Moved ${json.data.movedCount} customer(s) to ${json.data.targetRouteName}.`);
        setPreview(null);
        setSelectedIds([]);
        onCompleted?.();
      }
    } catch (e: any) {
      setErr(e?.message || 'Failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" className="btn btn-primary btn-sm" onClick={() => setOpen(true)}>
        Split / Transfer Route
      </button>

      {open && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setOpen(false)}
          style={{ position: 'fixed', inset: 0, zIndex: 9998, background: 'rgba(15,23,42,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
        >
          <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: '640px', maxHeight: '88vh', overflowY: 'auto', background: 'var(--surface)', color: 'var(--text)', borderRadius: '16px', border: '1px solid var(--border)', padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>Line Splitting &amp; Customer Transfer Wizard</h3>
              <button type="button" onClick={() => setOpen(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)' }}>
                <span className="material-icons-outlined">close</span>
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '12px' }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                Source Route
                <select className="form-control" value={sourceRouteId} onChange={(e) => { setSourceRouteId(e.target.value); setSelectedIds([]); setPreview(null); }}>
                  {routes.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </label>
              <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                Destination Route (existing)
                <select className="form-control" value={targetRouteId} onChange={(e) => { setTargetRouteId(e.target.value); setPreview(null); }}>
                  <option value="">+ Create new sub-line</option>
                  {routes.filter((r) => r.id !== sourceRouteId).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </label>
            </div>

            {!targetRouteId && (
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '12px' }}>
                New Sub-Line Name
                <input className="form-control" value={newRouteName} onChange={(e) => { setNewRouteName(e.target.value); setPreview(null); }} placeholder="e.g. Line 01-B (East)" />
              </label>
            )}

            <div style={{ border: '1px solid var(--border)', borderRadius: '10px', maxHeight: '190px', overflowY: 'auto', padding: '8px', marginBottom: '12px' }}>
              {sourceCustomers.length === 0 ? (
                <div style={{ padding: '12px', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>No customers on selected route.</div>
              ) : sourceCustomers.map((c) => (
                <label key={c.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '5px 6px', fontSize: '0.84rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={selectedIds.includes(c.id)} onChange={() => toggle(c.id)} />
                  <span>{c.name}</span>
                  <span style={{ color: 'var(--text-secondary)', fontSize: '0.76rem' }}>{c.customerCode}</span>
                </label>
              ))}
            </div>

            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '12px' }}>
              Reason / Note
              <input className="form-control" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Route rebalancing" />
            </label>

            {preview && (
              <div style={{ padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--primary-border)', background: 'var(--primary-tint)', fontSize: '0.83rem', marginBottom: '12px' }}>
                Impact Preview: <strong>{preview.customerCount}</strong> customer(s) · <strong>{preview.activeLoanCount}</strong> active loan(s) · ₹{Math.round(preview.totalOutstandingPrincipal).toLocaleString('en-IN')} principal → <strong>{preview.targetRoute.name}</strong>. Historical receipts retain original route attribution.
              </div>
            )}
            {err && <div style={{ color: 'var(--danger)', fontSize: '0.83rem', marginBottom: '10px' }}>{err}</div>}
            {msg && <div style={{ color: 'var(--success)', fontSize: '0.83rem', marginBottom: '10px', fontWeight: 600 }}>{msg}</div>}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => void run('preview')} disabled={busy}>Preview Impact</button>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => void run('execute')} disabled={busy || !preview}>Confirm Transfer</button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
