import { StatusBadge } from './StatusBadge';
import type { UiSize, UiTone } from './uiTypes';

export type ChecklistVariant = 'lifecycle-track' | 'compact-steps';

export type ChecklistStepItem = {
  key: string;
  title: string;
  subtitle?: string;
  icon?: string;
  status: 'DONE' | 'CURRENT' | 'SKIPPED' | 'RETURNED' | 'BLOCKED' | 'PENDING' | string;
  statusLabel: string;
  statusTone?: UiTone;
};

export function ChecklistTimeline({
  steps,
  ariaLabel,
  variant = 'lifecycle-track',
  size = 'md',
  listClassName,
}: {
  steps: ChecklistStepItem[];
  ariaLabel: string;
  variant?: ChecklistVariant;
  size?: UiSize;
  listClassName?: string;
}) {
  return (
    <ol
      className={['nidhi-checklist-track', `nidhi-checklist-track--${variant}`, `nidhi-checklist-track--${size}`, listClassName ?? ''].filter(Boolean).join(' ')}
      aria-label={ariaLabel}
    >
      {steps.map((step, index) => (
        <li key={step.key} data-status={step.status} className="nidhi-checklist-track__item member-lifecycle-step">
          <span className="nidhi-checklist-track__marker member-lifecycle-marker" aria-hidden="true">
            {step.icon ? (
              <span className="material-icons-outlined">{step.icon}</span>
            ) : step.status === 'DONE' ? (
              '✓'
            ) : step.status === 'SKIPPED' ? (
              '—'
            ) : step.status === 'CURRENT' ? (
              '●'
            ) : (
              index + 1
            )}
          </span>
          <div className="nidhi-checklist-track__copy member-lifecycle-copy">
            <strong>{step.title}</strong>
            {step.subtitle && <small>{step.subtitle}</small>}
          </div>
          <div className="nidhi-checklist-track__badge">
            <StatusBadge
              status={step.status}
              label={step.statusLabel}
              tone={step.statusTone}
              variant="soft"
              size="sm"
            />
          </div>
        </li>
      ))}
    </ol>
  );
}
