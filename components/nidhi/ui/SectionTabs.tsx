'use client';

import { useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react';
import type { UiSize } from './uiTypes';
import type { TabVariant } from './TabLinkStrip';

const subscribeNoop = () => () => {};

export type SectionTabItem<T extends string = string> = {
  id: T;
  label: string;
  count?: number;
  icon?: string;
};

export function SectionTabs<T extends string>({
  tabs,
  activeTab,
  onChange,
  ariaLabel,
  variant = 'default',
  size = 'md',
  actions,
}: {
  tabs: SectionTabItem<T>[];
  activeTab: T;
  onChange: (id: T) => void;
  ariaLabel: string;
  variant?: TabVariant;
  size?: UiSize;
  actions?: ReactNode;
}) {
  const ready = useSyncExternalStore(subscribeNoop, () => true, () => false);
  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const delta = event.key === 'ArrowRight' ? 1 : -1;
    const nextIndex = (index + delta + tabs.length) % tabs.length;
    onChange(tabs[nextIndex].id);
  }

  const classes = [
    'nidhi-tabs',
    `nidhi-tabs--${variant}`,
    `nidhi-tabs--${size}`,
    actions ? 'nidhi-tabs--with-actions' : '',
  ].filter(Boolean).join(' ');

  const tabButtons = tabs.map((tab, index) => {
    const selected = tab.id === activeTab;
    return (
      <button
        key={tab.id}
        type="button"
        role="tab"
        id={`tab-${tab.id}`}
        aria-selected={selected}
        aria-controls={`panel-${tab.id}`}
        tabIndex={selected ? 0 : -1}
        disabled={!ready}
        className="nidhi-tab"
        onClick={() => onChange(tab.id)}
        onKeyDown={(e) => handleKeyDown(e, index)}
      >
        {tab.icon && <span className="material-icons-outlined nidhi-icon--sm" aria-hidden="true">{tab.icon}</span>}
        <span>{tab.label}</span>
        {typeof tab.count === 'number' && <span className="nidhi-tab__count">{tab.count}</span>}
      </button>
    );
  });

  if (actions) {
    return (
      <div className={classes}>
        <div className="nidhi-tabs__group" role="tablist" aria-label={ariaLabel}>
          {tabButtons}
        </div>
        <div className="nidhi-tabs__actions">{actions}</div>
      </div>
    );
  }

  return (
    <div className={classes} role="tablist" aria-label={ariaLabel}>
      {tabButtons}
    </div>
  );
}
