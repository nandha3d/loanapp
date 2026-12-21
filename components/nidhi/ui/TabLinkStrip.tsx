import Link from 'next/link';
import type { ReactNode } from 'react';
import type { UiSize } from './uiTypes';

export type TabVariant = 'default' | 'pill-bar';

export type NavTabItem = {
  id: string;
  label: string;
  href: string;
  icon?: string;
  count?: number;
  active: boolean;
};

export function TabLinkStrip({
  tabs,
  ariaLabel,
  variant = 'pill-bar',
  size = 'md',
  className,
  actions,
}: {
  tabs: NavTabItem[];
  ariaLabel: string;
  variant?: TabVariant;
  size?: UiSize;
  className?: string;
  actions?: ReactNode;
}) {
  const tabLinks = tabs.map((tab) => (
    <Link
      key={tab.id}
      href={tab.href}
      aria-current={tab.active ? 'page' : undefined}
      className={`nidhi-tab${tab.active ? ' nidhi-tab--current' : ''}`}
    >
      {tab.icon && <span className="material-icons-outlined nidhi-icon--sm" aria-hidden="true">{tab.icon}</span>}
      <span>{tab.label}</span>
      {typeof tab.count === 'number' && <span className="nidhi-tab__count">{tab.count}</span>}
    </Link>
  ));

  return (
    <nav
      aria-label={ariaLabel}
      className={[
        'nidhi-tabs',
        `nidhi-tabs--${variant}`,
        `nidhi-tabs--${size}`,
        actions ? 'nidhi-tabs--with-actions' : '',
        className ?? '',
      ].filter(Boolean).join(' ')}
    >
      {actions ? (
        <>
          <div className="nidhi-tabs__group">{tabLinks}</div>
          <div className="nidhi-tabs__actions">{actions}</div>
        </>
      ) : (
        tabLinks
      )}
    </nav>
  );
}
