'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import type { OmniSearchResultItem } from '@/lib/search/omniSearch';

interface OmniSearchModalProps {
  activeModule?: string;
  placeholder?: string;
}

export default function OmniSearchModal({
  activeModule,
  placeholder = 'Search loans, borrowers, phone, vehicle…',
}: OmniSearchModalProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<OmniSearchResultItem[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      setQuery('');
      setResults([]);
      setError(null);
      setActiveIdx(0);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setError(null);
      setLoading(false);
      return;
    }

    const handle = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/v1/search?q=${encodeURIComponent(trimmed)}&limit=8`, {
          credentials: 'same-origin',
        });
        const json = await res.json();
        if (!res.ok) {
          setResults([]);
          setError(json?.error || 'Search failed');
        } else {
          setResults(json?.data?.results || []);
          setActiveIdx(0);
        }
      } catch {
        setError('Unable to reach search service');
      } finally {
        setLoading(false);
      }
    }, 220);

    return () => clearTimeout(handle);
  }, [query, open]);

  const navigate = useCallback((item: OmniSearchResultItem) => {
    setOpen(false);
    router.push(item.href);
  }, [router]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && results[activeIdx]) {
      e.preventDefault();
      navigate(results[activeIdx]);
    }
  };

  if (activeModule === 'chitfunds') return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open global search"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: '6px 12px',
          borderRadius: '999px',
          border: '1px solid var(--border)',
          background: 'var(--surface)',
          color: 'var(--text-secondary)',
          fontSize: '0.82rem',
          fontWeight: 500,
          cursor: 'pointer',
        }}
      >
        <span className="material-icons-outlined" style={{ fontSize: '16px' }}>search</span>
        <span style={{ whiteSpace: 'nowrap' }}>Search</span>
        <kbd style={{
          fontSize: '0.7rem',
          padding: '1px 5px',
          borderRadius: '4px',
          border: '1px solid var(--border)',
          background: 'var(--bg)',
          color: 'var(--text-secondary)',
        }}>Ctrl+K</kbd>
      </button>

      {mounted && open && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Global omni-search"
          onClick={() => setOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(15, 23, 42, 0.48)',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'center',
            padding: '80px 16px 24px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '600px',
              background: 'var(--surface)',
              color: 'var(--text)',
              borderRadius: '16px',
              border: '1px solid var(--border)',
              boxShadow: '0 24px 54px rgba(0,0,0,0.22)',
              overflow: 'hidden',
            }}
          >
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '14px 18px',
              borderBottom: '1px solid var(--border)',
            }}>
              <span className="material-icons-outlined" style={{ color: 'var(--primary)' }}>search</span>
              <input
                ref={inputRef}
                role="combobox"
                aria-expanded={results.length > 0}
                aria-autocomplete="list"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={placeholder}
                style={{
                  flex: 1,
                  border: 'none',
                  outline: 'none',
                  background: 'transparent',
                  color: 'var(--text)',
                  fontSize: '0.95rem',
                }}
              />
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close search"
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: 'var(--text-secondary)',
                }}
              >
                <span className="material-icons-outlined">close</span>
              </button>
            </div>

            <div style={{ maxHeight: '380px', overflowY: 'auto', padding: '8px' }}>
              {loading && (
                <div style={{ padding: '18px', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                  Searching…
                </div>
              )}
              {!loading && error && (
                <div style={{ padding: '16px', textAlign: 'center', color: 'var(--danger)', fontSize: '0.85rem' }}>
                  {error}
                </div>
              )}
              {!loading && !error && query.trim().length < 2 && (
                <div style={{ padding: '18px', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                  Type at least 2 characters (borrower name, loan #, phone, or vehicle #). Raw 12-digit Aadhaar lookup is blocked.
                </div>
              )}
              {!loading && !error && query.trim().length >= 2 && results.length === 0 && (
                <div style={{ padding: '18px', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                  No matching records in your active branch/module scope.
                </div>
              )}
              {!loading && !error && results.map((item, idx) => (
                <button
                  key={`${item.type}-${item.id}`}
                  type="button"
                  onClick={() => navigate(item)}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    textAlign: 'left',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: 'none',
                    cursor: 'pointer',
                    background: idx === activeIdx ? 'var(--primary-tint)' : 'transparent',
                    color: 'var(--text)',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: '0.88rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {item.title}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                      {item.subtitle}
                      {item.maskedIdentifier ? ` · ${item.maskedIdentifier}` : ''}
                    </div>
                  </div>
                  <span style={{
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    padding: '2px 8px',
                    borderRadius: '999px',
                    border: '1px solid var(--primary-border)',
                    background: 'var(--primary-light)',
                    color: 'var(--primary-dark)',
                    flexShrink: 0,
                  }}>
                    {item.type}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
