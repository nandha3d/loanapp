'use client';

import { toneClass, type UiSize, type UiTone } from './uiTypes';

export type StepTimelineVariant = 'horizontal-stepper' | 'theme-band' | 'compact-pills';
export type StepTimelineStatus = 'done' | 'active' | 'attention' | 'pending';

export type StepTimelineItem = {
  id: string;
  label: string;
  description?: string;
  icon?: string;
  srOnlyPrefix?: string;
  status?: StepTimelineStatus;
  done?: boolean;
  active?: boolean;
  disabled?: boolean;
  testId?: string;
  showNumberWhenPending?: boolean;
  onSelect?: () => void;
};

/**
 * Multi-variant global step timeline / stepper with theme-band container,
 * crisp white inner track, icon nodes, and color-coded progress states.
 */
export function StepTimeline({
  steps,
  variant = 'horizontal-stepper',
  size = 'md',
  tone = 'primary',
  ariaLabel,
  className = '',
}: {
  steps: StepTimelineItem[];
  variant?: StepTimelineVariant;
  size?: UiSize;
  tone?: UiTone;
  ariaLabel: string;
  className?: string;
}) {
  const listNode = (
    <ol className="nidhi-step-timeline__list">
      {steps.map((step, index) => {
        const state: StepTimelineStatus =
          step.status ?? (step.active ? 'active' : step.done ? 'done' : 'pending');
        const content = (
          <>
            <span className="nidhi-step-timeline__node" aria-hidden="true">
              {step.showNumberWhenPending ? (
                state === 'done' ? (
                  <span className="material-icons-outlined">check</span>
                ) : (
                  <span>{index + 1}</span>
                )
              ) : step.icon ? (
                <span className="material-icons-outlined">{step.icon}</span>
              ) : state === 'done' ? (
                <span className="material-icons-outlined">check</span>
              ) : (
                <span>{index + 1}</span>
              )}
            </span>
            <span className="nidhi-step-timeline__copy">
              <span className="nidhi-step-timeline__label">
                {step.srOnlyPrefix && <span className="sr-only">{`${step.srOnlyPrefix} `}</span>}
                {step.label}
              </span>
              {step.description && (
                <span className="nidhi-step-timeline__desc">{step.description}</span>
              )}
            </span>
          </>
        );

        return (
          <li
            key={step.id}
            className={`nidhi-step-timeline__item nidhi-step-timeline__item--${state}`}
          >
            {step.onSelect ? (
              <button
                type="button"
                data-testid={step.testId}
                className="nidhi-step-timeline__trigger"
                onClick={step.onSelect}
                disabled={step.disabled}
                aria-current={state === 'active' ? 'step' : undefined}
              >
                {content}
              </button>
            ) : (
              <div
                className="nidhi-step-timeline__trigger"
                aria-current={state === 'active' ? 'step' : undefined}
              >
                {content}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );

  return (
    <nav
      aria-label={ariaLabel}
      className={`nidhi-step-timeline nidhi-step-timeline--${variant} nidhi-step-timeline--${size} ${toneClass(tone)} ${className}`.trim()}
    >
      {listNode}
    </nav>
  );
}
