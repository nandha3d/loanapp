'use client';

import { useEffect, useState, useRef } from 'react';

export interface PlaybackPing {
  lat: number;
  lng: number;
  speedMps?: number | null;
  accuracyM?: number | null;
  isMocked?: boolean;
  pingType?: string | null;
  capturedAt: string;
}

interface RoutePlaybackBarProps {
  agents: Array<{ agentId: string; agentName: string }>;
  defaultDate?: string;
  onTrailLoaded?: (payload: { agentId: string; agentName: string; pings: PlaybackPing[] }) => void;
  onFocusPoint?: (point: {
    agentId: string;
    agentName: string;
    lat: number;
    lng: number;
    index: number;
    total: number;
    ping: PlaybackPing;
    travelled: PlaybackPing[];
  }) => void;
  onClear?: () => void;
}

/**
 * Interactive 1x / 2x / 4x / 8x GPS Route Replay Bar.
 * Uses dual-authed GET /api/v1/gps/history/[id] and drives live animated
 * replay beacon + travelled-trail highlight on the map.
 */
export default function RoutePlaybackBar({
  agents,
  defaultDate,
  onTrailLoaded,
  onFocusPoint,
  onClear,
}: RoutePlaybackBarProps) {
  const [selectedAgentId, setSelectedAgentId] = useState(agents[0]?.agentId || '');
  const [date, setDate] = useState(() => defaultDate || new Date().toISOString().slice(0, 10));
  const [pings, setPings] = useState<PlaybackPing[]>([]);
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<1 | 2 | 4 | 8>(1);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!selectedAgentId && agents[0]?.agentId) {
      setSelectedAgentId(agents[0].agentId);
    }
  }, [agents, selectedAgentId]);

  const loadHistory = async () => {
    if (!selectedAgentId) return;
    setLoading(true);
    setPlaying(false);
    setMsg(null);
    try {
      const from = `${date}T00:00:00.000Z`;
      const to = `${date}T23:59:59.999Z`;
      const res = await fetch(
        `/api/v1/gps/history/${encodeURIComponent(selectedAgentId)}?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&limit=500`,
        { credentials: 'same-origin' },
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to load trail');
      const items: PlaybackPing[] = Array.isArray(json?.data?.items)
        ? json.data.items
        : Array.isArray(json?.data)
          ? json.data
          : [];
      setPings(items);
      setCursor(0);
      const agent = agents.find((a) => a.agentId === selectedAgentId);
      if (agent && onTrailLoaded) {
        onTrailLoaded({ agentId: agent.agentId, agentName: agent.agentName, pings: items });
      }
      setMsg(
        items.length === 0
          ? 'No GPS pings recorded for this date.'
          : `Loaded ${items.length} waypoints`,
      );
      if (items.length >= 2) {
        setPlaying(true);
      }
    } catch (e: unknown) {
      const errMsg = e instanceof Error ? e.message : 'Unable to load playback trail';
      setPings([]);
      setMsg(errMsg);
    } finally {
      setLoading(false);
    }
  };

  const clearReplay = () => {
    setPlaying(false);
    setPings([]);
    setCursor(0);
    setMsg(null);
    onClear?.();
  };

  useEffect(() => {
    if (!playing || pings.length < 2) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }
    const intervalMs = Math.max(80, Math.round(800 / speed));
    timerRef.current = setInterval(() => {
      setCursor((prev) => {
        if (prev + 1 >= pings.length) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [playing, speed, pings.length]);

  useEffect(() => {
    const active = pings[cursor];
    const agent = agents.find((a) => a.agentId === selectedAgentId);
    if (active && agent && onFocusPoint) {
      onFocusPoint({
        agentId: agent.agentId,
        agentName: agent.agentName,
        lat: active.lat,
        lng: active.lng,
        index: cursor,
        total: pings.length,
        ping: active,
        travelled: pings.slice(0, cursor + 1),
      });
    }
  }, [cursor, pings, agents, selectedAgentId, onFocusPoint]);

  const currentPing = pings[cursor];
  const speedKmh =
    currentPing?.speedMps != null && Number.isFinite(Number(currentPing.speedMps))
      ? Math.round(Number(currentPing.speedMps) * 3.6)
      : null;

  return (
    <div
      style={{
        padding: '12px 16px',
        borderTop: '1px solid var(--border)',
        background: 'var(--bg)',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '8px',
        fontSize: '0.8rem',
      }}
    >
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, color: 'var(--text)' }}>
        <span className="material-icons-outlined" style={{ fontSize: 18, color: 'var(--primary)' }}>
          replay
        </span>
        Route Replay
      </span>

      <select
        className="form-control"
        style={{ width: 'auto', minWidth: 140, fontSize: '0.78rem', padding: '5px 8px' }}
        value={selectedAgentId}
        onChange={(e) => setSelectedAgentId(e.target.value)}
        aria-label="Replay agent"
      >
        {agents.map((a) => (
          <option key={a.agentId} value={a.agentId}>
            {a.agentName}
          </option>
        ))}
      </select>

      <input
        type="date"
        className="form-control"
        style={{ width: 'auto', fontSize: '0.78rem', padding: '5px 8px' }}
        value={date}
        onChange={(e) => setDate(e.target.value)}
        aria-label="Replay date"
      />

      <button
        type="button"
        className="btn btn-primary btn-sm"
        onClick={() => void loadHistory()}
        disabled={loading || !selectedAgentId}
      >
        {loading ? 'Loading…' : 'Load & Replay'}
      </button>

      {pings.length > 0 && (
        <>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setCursor((c) => Math.max(0, c - 10))}
            title="Jump back 10 points"
          >
            −10
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              if (cursor >= pings.length - 1) setCursor(0);
              setPlaying((p) => !p);
            }}
            style={{
              background: 'var(--primary)',
              color: '#ffffff',
              border: '1px solid var(--primary)',
              fontWeight: 700,
              padding: '4px 10px',
            }}
          >
            {playing ? 'Pause' : 'Play'}
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setCursor((c) => Math.min(pings.length - 1, c + 10))}
            title="Jump forward 10 points"
          >
            +10
          </button>

          <div style={{ display: 'inline-flex', gap: 4 }}>
            {([1, 2, 4, 8] as const).map((s) => (
              <button
                key={s}
                type="button"
                className="btn btn-sm"
                onClick={() => setSpeed(s)}
                style={{
                  border: '1px solid var(--border)',
                  background: speed === s ? 'var(--primary)' : 'var(--surface)',
                  color: speed === s ? '#ffffff' : 'var(--text)',
                  padding: '3px 7px',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                }}
              >
                {s}x
              </button>
            ))}
          </div>

          <input
            type="range"
            min={0}
            max={Math.max(0, pings.length - 1)}
            value={cursor}
            onChange={(e) => setCursor(Number(e.target.value))}
            aria-label="Playback position"
            style={{ width: 150, accentColor: 'var(--primary)' }}
          />

          <span style={{ color: 'var(--text-secondary)', fontVariantNumeric: 'tabular-nums' }}>
            <strong>{cursor + 1}/{pings.length}</strong>
            {currentPing ? ` · ${new Date(currentPing.capturedAt).toLocaleTimeString('en-IN')}` : ''}
            {speedKmh !== null ? ` · ${speedKmh} km/h` : ''}
            {currentPing?.accuracyM != null ? ` · ±${Math.round(Number(currentPing.accuracyM))}m` : ''}
          </span>

          {currentPing?.isMocked && (
            <span
              style={{
                padding: '2px 8px',
                borderRadius: 999,
                fontSize: '0.7rem',
                fontWeight: 800,
                background: 'var(--danger-bg, rgba(239,68,68,.12))',
                color: 'var(--danger)',
              }}
            >
              FAKE GPS
            </span>
          )}

          <button type="button" className="btn btn-ghost btn-sm" onClick={clearReplay}>
            Clear
          </button>
        </>
      )}

      {msg && pings.length === 0 && (
        <span style={{ color: 'var(--text-secondary)', fontSize: '0.76rem' }}>{msg}</span>
      )}
    </div>
  );
}
