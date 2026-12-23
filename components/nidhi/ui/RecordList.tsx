import type { ReactNode } from 'react';
import Link from 'next/link';
import { StatusBadge, type StatusBadgeVariant } from './StatusBadge';
import type { UiSize, UiTone } from './uiTypes';

export type RecordListVariant = 'directory-cards' | 'compact-rows';

export type RecordListBadge = {
  id?: string;
  status: string;
  label: string;
  tone?: UiTone;
  variant?: StatusBadgeVariant;
};

export type RecordListItem = {
  id: string;
  title: string;
  href?: string;
  subtitle?: string;
  meta?: string;
  avatarIcon?: string;
  avatarTone?: UiTone;
  badges?: RecordListBadge[];
  actions?: ReactNode;
};

export function RecordList({
  items,
  variant = 'directory-cards',
  size = 'md',
  listClassName,
}: {
  items: RecordListItem[];
  variant?: RecordListVariant;
  size?: UiSize;
  listClassName?: string;
}) {
  if (items.length === 0) return null;

  return (
    <ul className={['nidhi-record-list', `nidhi-record-list--${variant}`, `nidhi-record-list--${size}`, listClassName ?? ''].filter(Boolean).join(' ')}>
      {items.map((item) => {
        const tone = item.avatarTone ?? 'info';
        return (
          <li key={item.id} className="nidhi-record-list__item">
            <div className="nidhi-record-list__identity">
              {item.avatarIcon && (
                <span className={`nidhi-record-list__avatar nidhi-tone nidhi-tone--${tone}`} aria-hidden="true">
                  <span className="material-icons-outlined">{item.avatarIcon}</span>
                </span>
              )}
              <div className="nidhi-record-list__text">
                {item.href ? (
                  <Link href={item.href} className="nidhi-record-list__title nidhi-cell-link nidhi-cell-link--primary">
                    {item.title}
                  </Link>
                ) : (
                  <strong className="nidhi-record-list__title">{item.title}</strong>
                )}
                {item.subtitle && <small className="nidhi-record-list__sub">{item.subtitle}</small>}
                {item.meta && <small className="nidhi-record-list__meta">{item.meta}</small>}
              </div>
            </div>

            {item.badges && item.badges.length > 0 && (
              <div className="nidhi-record-list__status">
                {item.badges.map((badge, idx) => (
                  <StatusBadge
                    key={badge.id ?? `${item.id}-b-${idx}`}
                    status={badge.status}
                    label={badge.label}
                    tone={badge.tone}
                    variant={badge.variant ?? 'soft'}
                    size="sm"
                  />
                ))}
              </div>
            )}

            {item.actions && (
              <div className="nidhi-record-list__actions">{item.actions}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
