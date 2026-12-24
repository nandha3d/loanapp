'use client';

import { useState } from 'react';
import type { CopilotResponse } from '@/lib/ai/opsCopilot';

const QUICK_PROMPTS = [
  'How much collection today?',
  'Payment mode breakdown',
  'Which route has highest pending?',
  'Show overdue risk summary',
  'Pending approvals count',
];

export default function OpsCopilotCard() {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<CopilotResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const ask = async (q: string) => {
    const clean = q.trim();
    if (!clean) return;
    setQuestion(clean);
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/analytics/copilot', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: clean }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Copilot error');
      setResponse(json.data);
    } catch (e: any) {
      setError(e?.message || 'Unable to answer right now');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="card" style={{ padding: '18px 20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text)' }}>AI Financial Copilot (Zero-PII · Read-Only)</h3>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
            Grounded strictly in live server-computed metrics — zero borrower PII leaves the boundary.
          </div>
        </div>
      </div>

      <form
        onSubmit={(e) => { e.preventDefault(); void ask(question); }}
        style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}
      >
        <input
          type="text"
          className="form-control"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask e.g. How much collection today?"
          style={{ flex: 1, minWidth: '220px' }}
        />
        <button type="submit" className="btn btn-primary btn-sm" disabled={loading}>
          {loading ? 'Checking…' : 'Ask'}
        </button>
      </form>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '10px' }}>
        {QUICK_PROMPTS.map((p) => (
          <button
            key={p}
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => void ask(p)}
            style={{ fontSize: '0.75rem', border: '1px solid var(--border)', borderRadius: '999px' }}
          >
            {p}
          </button>
        ))}
      </div>

      {error && (
        <div style={{ marginTop: '12px', fontSize: '0.84rem', color: 'var(--danger)' }}>{error}</div>
      )}

      {response && (
        <div style={{
          marginTop: '12px',
          padding: '12px 14px',
          borderRadius: '10px',
          border: '1px solid var(--primary-border)',
          background: 'var(--primary-tint)',
          fontSize: '0.88rem',
          color: 'var(--text)',
        }}>
          <div style={{ fontWeight: 600 }}>{response.answer}</div>
          <div style={{ marginTop: '6px', fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
            Source: {response.citations.join(', ')} · Scope: {response.scope.appType}/{response.scope.branchId || 'all'} · {new Date(response.computedAt).toLocaleTimeString()}
          </div>
        </div>
      )}
    </div>
  );
}
