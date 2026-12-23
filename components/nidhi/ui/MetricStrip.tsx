import Link from 'next/link';
import type { ReactNode } from 'react';
import type { UiSize, UiTone } from './uiTypes';

export type MetricCardVariant = 'standard' | 'wave-featured' | 'wave-compact' | 'minimal';

export type MetricItem = {
  id: string;
  label: string;
  value: string | number;
  icon: string;
  helper?: string;
  asOf?: string;
  href?: string;
  onClick?: () => void;
  unavailable?: boolean;
  tone?: UiTone;
  trendIcon?: string;
  watermarkIcon?: string;
  action?: ReactNode;
};

function MetricWaveBackdrop() {
  return (
    <svg
      viewBox="0 0 320 56"
      preserveAspectRatio="none"
      className="nidhi-metric-card__wave"
      aria-hidden="true"
    >
      <path d="M0 36 C72 8, 160 54, 236 24 C272 10, 300 22, 320 14 L320 56 L0 56 Z" />
    </svg>
  );
}

export function MetricStrip({
  items,
  ariaLabel,
  rightSlot,
  variant = 'standard',
  size = 'md',
}: {
  items: MetricItem[];
  ariaLabel: string;
  rightSlot?: ReactNode;
  variant?: MetricCardVariant;
  size?: UiSize;
}) {
  const isWave = variant === 'wave-featured' || variant === 'wave-compact';
  const stripClasses = [
    'nidhi-metric-strip',
    `nidhi-metric-strip--${variant}`,
    `nidhi-metric-strip--${size}`,
  ].join(' ');

  return (
    <section className={stripClasses} aria-label={ariaLabel}>
      {items.map((item) => {
        const tone = item.tone ?? 'primary';
        const cardClasses = [
          'nidhi-metric-card',
          `nidhi-metric-card--${variant}`,
          `nidhi-metric-card--${size}`,
          `nidhi-tone nidhi-tone--${tone}`,
          item.href || item.onClick ? 'nidhi-metric-card--interactive' : '',
        ].filter(Boolean).join(' ');

        const body = isWave ? (
          <>
            <MetricWaveBackdrop />
            {variant === 'wave-compact' && (
              <span className="nidhi-metric-card__watermark material-icons-outlined" aria-hidden="true">
                {item.watermarkIcon ?? item.icon}
              </span>
            )}
            <div className="nidhi-metric-card__row">
              <span className="nidhi-metric-card__icon nidhi-metric-card__icon--badge" aria-hidden="true">
                <span className="material-icons-outlined">{item.icon}</span>
              </span>
              <div className="nidhi-metric-card__content">
                <span className="nidhi-metric-card__label">{item.label}</span>
                <p className="nidhi-metric-card__value">
                  {item.unavailable ? '—' : item.value}
                </p>
                {(item.helper || item.asOf) && (
                  <div className="nidhi-metric-card__meta">
                    {item.trendIcon && (
                      <span className="material-icons-outlined nidhi-metric-card__trend" aria-hidden="true">
                        {item.trendIcon}
                      </span>
                    )}
                    <span>{item.asOf ?? item.helper}</span>
                  </div>
                )}
                {item.action && !item.href && !item.onClick && (
                  <div className="nidhi-metric-card__action">{item.action}</div>
                )}
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="nidhi-metric-card__top">
              <span className="nidhi-metric-card__label">{item.label}</span>
              <span className="nidhi-metric-card__icon" aria-hidden="true">
                <span className="material-icons-outlined">{item.icon}</span>
              </span>
            </div>
            <p className="nidhi-metric-card__value">
              {item.unavailable ? '—' : item.value}
            </p>
            {(item.helper || item.asOf) && (
              <div className="nidhi-metric-card__meta">
                <span>{item.helper ?? ''}</span>
                {item.asOf && <span>{item.asOf}</span>}
              </div>
            )}
            {item.action && !item.href && !item.onClick && (
              <div className="nidhi-metric-card__action">{item.action}</div>
            )}
          </>
        );

        if (item.href) {
          return (
            <Link key={item.id} href={item.href} className={cardClasses}>
              {body}
            </Link>
          );
        }

        if (item.onClick) {
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className={`${cardClasses} nidhi-metric-card--btn`}
            >
              {body}
            </button>
          );
        }

        return (
          <article key={item.id} className={cardClasses}>
            {body}
          </article>
        );
      })}
      {rightSlot}
    </section>
  );
}
