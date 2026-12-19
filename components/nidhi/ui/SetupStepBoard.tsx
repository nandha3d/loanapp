'use client';

import type { ReactNode } from 'react';
import { ActionButton } from './ActionControl';
import { toneClass, type UiSize, type UiTone } from './uiTypes';

export type SetupStepBoardVariant = 'guided-cards' | 'compact-cards';
export type SetupStepState = 'done' | 'provisional' | 'active' | 'attention' | 'pending';

export type SetupStepBoardItem = {
  id: string;
  stepNumber: number;
  icon: string;
  iconTone?: UiTone;
  title: string;
  description: string;
  meta?: ReactNode;
  state: SetupStepState;
  statusLabel: string;
  statusHint?: string;
  actionLabel?: string;
  actionIcon?: string;
  actionHint?: string;
  testId?: string;
  onAction: () => void;
};

/**
 * Multi-variant connected vertical setup step board (guided-cards | compact-cards).
 * Preserves uniform crisp borders and theme custom properties across all states.
 */
export function SetupStepBoard({
  items,
  variant = 'guided-cards',
  size = 'md',
  ariaLabel,
}: {
  items: SetupStepBoardItem[];
  variant?: SetupStepBoardVariant;
  size?: UiSize;
  ariaLabel: string;
}) {
  return (
    <ol
      className={`nidhi-setup-board nidhi-setup-board--${variant} nidhi-setup-board--${size}`}
      aria-label={ariaLabel}
    >
      {items.map((item) => {
        const iconTone = item.iconTone ?? (item.state === 'done' ? 'success' : item.state === 'attention' ? 'danger' : 'primary');
        return (
          <li
            key={item.id}
            data-testid={item.testId}
            className={`nidhi-setup-board__row nidhi-setup-board__row--${item.state}`}
          >
            <div className="nidhi-setup-board__rail" aria-hidden="true">
              <span className="nidhi-setup-board__node">
                {item.state === 'done' ? (
                  <span className="material-icons-outlined">check</span>
                ) : (
                  <span>{item.stepNumber}</span>
                )}
              </span>
            </div>

            <article className="nidhi-setup-board__card">
              <div className="nidhi-setup-board__main">
                <span className={`nidhi-setup-board__icon ${toneClass(iconTone)}`} aria-hidden="true">
                  <span className="material-icons-outlined">{item.icon}</span>
                </span>
                <div className="nidhi-setup-board__copy">
                  <h3>{`${item.stepNumber}. ${item.title}`}</h3>
                  <p className="nidhi-setup-board__desc">{item.description}</p>
                  {item.meta && <div className="nidhi-setup-board__meta">{item.meta}</div>}
                </div>
              </div>

              <div className="nidhi-setup-board__aside">
                {item.state === 'done' && (
                  <>
                    <div className="nidhi-setup-board__pill nidhi-setup-board__pill--done">
                      <span className="material-icons-outlined" aria-hidden="true">check_circle</span>
                      <div className="nidhi-setup-board__pill-copy">
                        <strong>{item.statusLabel}</strong>
                        {item.statusHint && <small>{item.statusHint}</small>}
                      </div>
                    </div>
                    {item.actionLabel && (
                      <ActionButton type="button" variant="outline-pill" size="sm" onClick={item.onAction}>
                        {item.actionLabel}
                      </ActionButton>
                    )}
                  </>
                )}

                {item.state === 'provisional' && (
                  <>
                    <div className="nidhi-setup-board__pill nidhi-setup-board__pill--provisional">
                      <span className="material-icons-outlined" aria-hidden="true">pending_actions</span>
                      <div className="nidhi-setup-board__pill-copy">
                        <strong>{item.statusLabel}</strong>
                        {item.statusHint && <small>{item.statusHint}</small>}
                      </div>
                    </div>
                    {item.actionLabel && (
                      <ActionButton type="button" variant="outline-pill" size="sm" onClick={item.onAction}>
                        {item.actionLabel}
                      </ActionButton>
                    )}
                  </>
                )}

                {item.state === 'active' && (
                  <div className="nidhi-setup-board__cta-wrap">
                    <ActionButton
                      type="button"
                      variant="primary-pill"
                      size="md"
                      icon={item.actionIcon ?? 'settings'}
                      onClick={item.onAction}
                    >
                      {`${item.actionLabel ?? item.statusLabel} →`}
                    </ActionButton>
                    {item.actionHint && <small className="nidhi-setup-board__hint">{item.actionHint}</small>}
                  </div>
                )}

                {item.state === 'attention' && (
                  <div className="nidhi-setup-board__cta-wrap">
                    <ActionButton
                      type="button"
                      variant="primary-pill"
                      size="md"
                      icon={item.actionIcon ?? 'priority_high'}
                      onClick={item.onAction}
                    >
                      {`${item.actionLabel ?? item.statusLabel} →`}
                    </ActionButton>
                    {item.statusHint && <small className="nidhi-setup-board__hint">{item.statusHint}</small>}
                  </div>
                )}

                {item.state === 'pending' && (
                  <button
                    type="button"
                    className="nidhi-setup-board__pill nidhi-setup-board__pill--pending"
                    onClick={item.onAction}
                  >
                    <span className="material-icons-outlined" aria-hidden="true">lock</span>
                    <div className="nidhi-setup-board__pill-copy">
                      <strong>{item.statusLabel}</strong>
                      {item.statusHint && <small>{item.statusHint}</small>}
                    </div>
                  </button>
                )}
              </div>
            </article>
          </li>
        );
      })}
    </ol>
  );
}
