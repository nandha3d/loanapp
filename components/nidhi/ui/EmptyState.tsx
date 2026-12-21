import type { ReactNode } from 'react';

export function EmptyState({
  icon = 'inbox',
  title,
  description,
  action,
}: {
  icon?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="nidhi-empty" role="status">
      <span className="material-icons-outlined" aria-hidden="true">{icon}</span>
      <h3 className="nidhi-empty__title">{title}</h3>
      {description && <p className="nidhi-empty__desc">{description}</p>}
      {action && <div>{action}</div>}
    </div>
  );
}

export function InlineNotice({
  tone = 'info',
  message,
  action,
  role,
  onDismiss,
  dismissLabel = 'Close',
}: {
  tone?: 'info' | 'success' | 'warning' | 'danger';
  message: string;
  action?: ReactNode;
  role?: 'alert' | 'status';
  onDismiss?: () => void;
  dismissLabel?: string;
}) {
  const iconMap = {
    info: 'info',
    success: 'check_circle',
    warning: 'warning_amber',
    danger: 'error_outline',
  } as const;
  return (
    <div
      className={`nidhi-notice nidhi-notice--${tone}`}
      role={role ?? (tone === 'danger' ? 'alert' : 'status')}
    >
      <div className="nidhi-notice__body">
        <span className="material-icons-outlined" aria-hidden="true">{iconMap[tone]}</span>
        <span>{message}</span>
      </div>
      {(action || onDismiss) && (
        <div className="nidhi-notice__actions">
          {action}
          {onDismiss && (
            <button
              type="button"
              className="nidhi-notice__close"
              onClick={onDismiss}
              aria-label={dismissLabel}
            >
              <span className="material-icons-outlined" aria-hidden="true">close</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
