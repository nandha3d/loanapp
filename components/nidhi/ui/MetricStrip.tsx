import Link from 'next/link';
import type { ReactNode } from 'react';

export type MetricItem = {
  id: string;
  label: string;
  value: string | number;
  icon: string;
  helper?: string;
  asOf?: string;
  href?: string;
  unavailable?: boolean;
};

export function MetricStrip({
  items,
  ariaLabel,
  rightSlot,
}: {
  items: MetricItem[];
  ariaLabel: string;
  rightSlot?: ReactNode;
}) {
  return (
    <section className="nidhi-metric-strip" aria-label={ariaLabel}>
      {items.map((item) => {
        const body = (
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
          </>
        );

        if (item.href) {
          return (
            <Link
              key={item.id}
              href={item.href}
              className="nidhi-metric-card nidhi-metric-card--interactive"
              style={{ textDecoration: 'none' }}
            >
              {body}
            </Link>
          );
        }

        return (
          <article key={item.id} className="nidhi-metric-card">
            {body}
          </article>
        );
      })}
      {rightSlot}
    </section>
  );
}
