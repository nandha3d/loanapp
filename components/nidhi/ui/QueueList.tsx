import Link from 'next/link';
import type { UiSize, UiTone } from './uiTypes';

export type QueueListVariant = 'status-dots' | 'kv-divider' | 'pill-rows';

export type QueueListItem = {
  id: string;
  label: string;
  value: string | number;
  tone?: UiTone;
  href?: string;
};

export function QueueList({
  items,
  variant = 'status-dots',
  size = 'md',
}: {
  items: QueueListItem[];
  variant?: QueueListVariant;
  size?: UiSize;
}) {
  return (
    <dl className={`nidhi-queue-list nidhi-queue-list--${variant} nidhi-queue-list--${size}`}>
      {items.map((item) => {
        const tone = item.tone ?? 'primary';
        const rowBody = (
          <>
            <dt className="nidhi-queue-list__label">
              {variant === 'status-dots' && (
                <span className={`nidhi-queue-list__dot nidhi-tone nidhi-tone--${tone}`} aria-hidden="true" />
              )}
              <span>{item.label}</span>
            </dt>
            <dd className="nidhi-queue-list__value">{item.value}</dd>
          </>
        );

        if (item.href) {
          return (
            <Link key={item.id} href={item.href} className="nidhi-queue-list__row nidhi-queue-list__row--link">
              {rowBody}
            </Link>
          );
        }

        return (
          <div key={item.id} className="nidhi-queue-list__row">
            {rowBody}
          </div>
        );
      })}
    </dl>
  );
}
