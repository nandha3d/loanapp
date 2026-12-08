'use client';

import type { ReactNode } from 'react';
import type { en } from '@/i18n/en';

export type WizardStep = {
  id: string;
  title: string;
};

export function TransactionSummary({
  title,
  items,
}: {
  title?: string;
  items: { label: string; value: ReactNode }[];
}) {
  return (
    <section className="workspace-panel" aria-label={title ?? 'Summary'}>
      {title && <h3 style={{ marginBottom: 'var(--space-sm)' }}>{title}</h3>}
      <dl className="nidhi-kv-grid">
        {items.map((item) => (
          <div key={item.label} className="nidhi-kv-item">
            <dt>{item.label}</dt>
            <dd>{item.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function TransactionWizard({
  copy,
  steps,
  currentStep,
  onStepChange,
  onSubmit,
  canContinue = true,
  busy = false,
  submitLabel,
  children,
}: {
  copy: typeof en.nidhi;
  steps: WizardStep[];
  currentStep: number;
  onStepChange: (step: number) => void;
  onSubmit?: () => void;
  canContinue?: boolean;
  busy?: boolean;
  submitLabel?: string;
  children: ReactNode;
}) {
  const isFirst = currentStep <= 0;
  const isLast = currentStep >= steps.length - 1;

  return (
    <div className="workspace-stack">
      <ol className="nidhi-wizard-steps" aria-label={`${copy.uiStepLabel} ${currentStep + 1} ${copy.uiOf} ${steps.length}`}>
        {steps.map((step, idx) => {
          const stateClass = idx === currentStep
            ? 'nidhi-wizard-step--active'
            : idx < currentStep
              ? 'nidhi-wizard-step--done'
              : '';
          return (
            <li key={step.id} className={`nidhi-wizard-step ${stateClass}`}>
              <span className="nidhi-wizard-step__num" aria-hidden="true">
                {idx < currentStep ? '✓' : idx + 1}
              </span>
              <span>{step.title}</span>
            </li>
          );
        })}
      </ol>
      <div>{children}</div>
      <div className="workspace-row-actions" style={{ justifyContent: 'space-between' }}>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={isFirst || busy}
          onClick={() => onStepChange(Math.max(0, currentStep - 1))}
        >
          {copy.uiBack}
        </button>
        {!isLast ? (
          <button
            type="button"
            className="btn btn-primary"
            disabled={!canContinue || busy}
            onClick={() => onStepChange(Math.min(steps.length - 1, currentStep + 1))}
          >
            {copy.uiContinue}
          </button>
        ) : onSubmit ? (
          <button
            type="button"
            className="btn btn-primary"
            disabled={!canContinue || busy}
            onClick={onSubmit}
          >
            {submitLabel ?? copy.uiConfirm}
          </button>
        ) : null}
      </div>
    </div>
  );
}
