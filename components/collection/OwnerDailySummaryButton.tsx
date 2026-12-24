'use client';

import { useState } from 'react';
import { createPortal } from 'react-dom';
import type { OwnerDailySummaryPayload } from '@/lib/collection/bulkOutcomes';

export default function OwnerDailySummaryButton({ date }: { date?: string }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<OwnerDailySummaryPayload | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const loadPreview = async () => {
    setOpen(true);
    setLoading(true);
    setStatus(null);
    try {
      const url = date ? `/api/v1/collection/owner-summary?date=${encodeURIComponent(date)}` : '/api/v1/collection/owner-summary';
      const res = await fetch(url, { credentials: 'same-origin' });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to load summary');
      setSummary(json.data);
    } catch (e: any) {
      setStatus(e?.message || 'Error');
    } finally {
      setLoading(false);
    }
  };

  const dispatch = async () => {
    setLoading(true);
    setStatus(null);
    try {
      const res = await fetch('/api/v1/collection/owner-summary', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Dispatch failed');
      setSummary(json.data);
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(json.data.whatsappText).catch(() => undefined);
      }
      setStatus('Audit snapshot saved & WhatsApp summary copied to clipboard.');
    } catch (e: any) {
      setStatus(e?.message || 'Error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => void loadPreview()}>
        <span className="material-icons-outlined" style={{ fontSize: '16px', marginRight: '4px' }}>summarize</span>
        Owner Daily Report
      </button>

      {open && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setOpen(false)}
          style={{ position: 'fixed', inset: 0, zIndex: 9998, background: 'rgba(15,23,42,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
        >
          <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: '520px', background: 'var(--surface)', color: 'var(--text)', borderRadius: '16px', border: '1px solid var(--border)', padding: '20px' }}>
            <h3 style={{ margin: '0 0 10px', fontSize: '1rem', fontWeight: 700 }}>Owner Daily Collection Summary (Zero PII)</h3>
            {loading && <div style={{ padding: '16px', color: 'var(--text-secondary)' }}>Loading…</div>}
            {!loading && summary && (
              <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: '0.84rem', background: 'var(--bg)', padding: '12px', borderRadius: '10px', border: '1px solid var(--border)' }}>
                {summary.whatsappText}
              </pre>
            )}
            {status && <div style={{ marginTop: '8px', fontSize: '0.8rem', color: 'var(--success)', fontWeight: 600 }}>{status}</div>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '14px' }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>Close</button>
              <button type="button" className="btn btn-primary btn-sm" disabled={loading || !summary} onClick={() => void dispatch()}>
                Audit &amp; Copy for WhatsApp
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
