'use client';

import { toneClass, type UiSize, type UiTone } from './uiTypes';

export type ProgressCircleVariant = 'ring' | 'compact';

/**
 * Multi-variant circular progress indicator using SVG presentation attributes
 * and CSS custom properties (zero inline styles).
 */
export function ProgressCircle({
  value,
  label,
  sublabel,
  variant = 'ring',
  size = 'md',
  tone = 'primary',
}: {
  value: number;
  label?: string;
  sublabel?: string;
  variant?: ProgressCircleVariant;
  size?: UiSize;
  tone?: UiTone;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <div className={`nidhi-progress-circle nidhi-progress-circle--${variant} nidhi-progress-circle--${size} ${toneClass(tone)}`}>
      <div className="nidhi-progress-circle__graphic" role="progressbar" aria-valuenow={clamped} aria-valuemin={0} aria-valuemax={100} aria-label={label ?? `${clamped}%`}>
        <svg viewBox="0 0 100 100" className="nidhi-progress-circle__svg" aria-hidden="true">
          <circle
            className="nidhi-progress-circle__track"
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            strokeWidth="10"
          />
          <circle
            className="nidhi-progress-circle__fill"
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            transform="rotate(-90 50 50)"
          />
        </svg>
        <span className="nidhi-progress-circle__value">{clamped}%</span>
      </div>
      {(label || sublabel) && (
        <div className="nidhi-progress-circle__caption">
          {label && <span className="nidhi-progress-circle__label">{label}</span>}
          {sublabel && <strong className="nidhi-progress-circle__sublabel">{sublabel}</strong>}
        </div>
      )}
    </div>
  );
}
