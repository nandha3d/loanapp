import type { UiSize, UiTone } from './uiTypes';

export type StatusTone = UiTone;
export type StatusBadgeVariant = 'soft' | 'dot' | 'solid' | 'outline';

const STATUS_TONE_MAP: Record<string, { tone: StatusTone; icon: string }> = {
  ACTIVE: { tone: 'success', icon: 'check_circle' },
  APPROVED: { tone: 'success', icon: 'verified' },
  ALLOW: { tone: 'success', icon: 'verified' },
  POSTED: { tone: 'success', icon: 'receipt_long' },
  PAID: { tone: 'success', icon: 'payments' },
  CLEARED: { tone: 'success', icon: 'task_alt' },
  CLOSED: { tone: 'info', icon: 'lock' },
  OPEN: { tone: 'success', icon: 'lock_open' },
  PENDING: { tone: 'warning', icon: 'schedule' },
  PENDING_REVIEW: { tone: 'warning', icon: 'pending_actions' },
  REVIEW_ONLY: { tone: 'info', icon: 'visibility' },
  EXCEPTION_REVIEW: { tone: 'warning', icon: 'report_problem' },
  RETURNED: { tone: 'warning', icon: 'assignment_return' },
  REJECTED: { tone: 'danger', icon: 'cancel' },
  DENY: { tone: 'danger', icon: 'block' },
  FAILED: { tone: 'danger', icon: 'error' },
  REVERSED: { tone: 'danger', icon: 'undo' },
  SUSPENDED: { tone: 'danger', icon: 'pause_circle' },
  LOCKED: { tone: 'neutral', icon: 'lock' },
  DRAFT: { tone: 'neutral', icon: 'edit_note' },
  SUBMITTED: { tone: 'warning', icon: 'send' },
  IN_REVIEW: { tone: 'warning', icon: 'pending_actions' },
  AUTHORIZED: { tone: 'primary', icon: 'verified' },
  EXECUTED: { tone: 'success', icon: 'check_circle' },
  EXPIRED: { tone: 'danger', icon: 'schedule' },
  CANCELLED: { tone: 'neutral', icon: 'block' },
  NOT_STARTED: { tone: 'neutral', icon: 'hourglass_empty' },
  AWAITING_SETTLEMENT: { tone: 'warning', icon: 'schedule_send' },
  COMPLIANT: { tone: 'success', icon: 'verified' },
  NON_COMPLIANT: { tone: 'danger', icon: 'warning' },
  UNKNOWN_LEGACY: { tone: 'neutral', icon: 'help_outline' },
  NONE: { tone: 'neutral', icon: 'remove_circle_outline' },
  RECEIVED: { tone: 'info', icon: 'mark_email_read' },
  PRESENTED: { tone: 'warning', icon: 'send' },
  PENDING_ACCEPTANCE: { tone: 'warning', icon: 'hourglass_top' },
  ACCEPTED: { tone: 'success', icon: 'check_circle' },
  RETURNED_ACKNOWLEDGED: { tone: 'info', icon: 'assignment_turned_in' },
  BALANCED: { tone: 'success', icon: 'balance' },
  OVERAGE: { tone: 'warning', icon: 'trending_up' },
  SHORTAGE: { tone: 'danger', icon: 'trending_down' },
  IN: { tone: 'success', icon: 'south_west' },
  OUT: { tone: 'warning', icon: 'north_east' },
};

export function resolveStatusTone(status: string): { tone: StatusTone; icon: string } {
  const key = status.trim().toUpperCase().replace(/[\s-]+/g, '_');
  return STATUS_TONE_MAP[key] ?? { tone: 'neutral', icon: 'label' };
}

export function StatusBadge({
  status,
  label,
  tone,
  icon,
  variant = 'soft',
  size = 'md',
}: {
  status: string;
  label?: string;
  tone?: StatusTone;
  icon?: string;
  variant?: StatusBadgeVariant;
  size?: UiSize;
}) {
  const resolved = resolveStatusTone(status);
  const finalTone = tone ?? resolved.tone;
  const finalIcon = icon ?? resolved.icon;
  return (
    <span className={`nidhi-status nidhi-status--${finalTone} nidhi-status--${variant} nidhi-status--${size}`}>
      {variant === 'dot' ? (
        <span className="nidhi-status__dot" aria-hidden="true" />
      ) : (
        <span className="material-icons-outlined" aria-hidden="true">{finalIcon}</span>
      )}
      <span>{label ?? status}</span>
    </span>
  );
}
