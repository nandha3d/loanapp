import Link from 'next/link';
import type { ReactNode } from 'react';
import type { UiSize, UiTone } from './uiTypes';

export type ActionVariant = 'primary-pill' | 'outline-pill' | 'soft-tile' | 'secondary' | 'ghost';

function buildActionClass(variant: ActionVariant, size: UiSize, tone?: UiTone, className?: string): string {
  return [
    'nidhi-action',
    `nidhi-action--${variant}`,
    `nidhi-action--${size}`,
    tone ? `nidhi-tone nidhi-tone--${tone}` : '',
    className ?? '',
  ].filter(Boolean).join(' ');
}

function ActionContent({
  icon,
  trailingIcon,
  children,
}: {
  icon?: string;
  trailingIcon?: string;
  children: ReactNode;
}) {
  return (
    <>
      {icon && <span className="material-icons-outlined nidhi-action__icon" aria-hidden="true">{icon}</span>}
      <span className="nidhi-action__label">{children}</span>
      {trailingIcon && <span className="material-icons-outlined nidhi-action__trailing" aria-hidden="true">{trailingIcon}</span>}
    </>
  );
}

export function ActionLink({
  href,
  variant = 'primary-pill',
  size = 'md',
  tone,
  icon,
  trailingIcon,
  className,
  children,
}: {
  href: string;
  variant?: ActionVariant;
  size?: UiSize;
  tone?: UiTone;
  icon?: string;
  trailingIcon?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} className={buildActionClass(variant, size, tone, className)}>
      <ActionContent icon={icon} trailingIcon={trailingIcon}>{children}</ActionContent>
    </Link>
  );
}

export function ActionButton({
  type = 'button',
  variant = 'primary-pill',
  size = 'md',
  tone,
  icon,
  trailingIcon,
  disabled = false,
  onClick,
  className,
  ariaLabel,
  children,
}: {
  type?: 'button' | 'submit' | 'reset';
  variant?: ActionVariant;
  size?: UiSize;
  tone?: UiTone;
  icon?: string;
  trailingIcon?: string;
  disabled?: boolean;
  onClick?: () => void;
  className?: string;
  ariaLabel?: string;
  children: ReactNode;
}) {
  return (
    <button
      type={type}
      className={buildActionClass(variant, size, tone, className)}
      disabled={disabled}
      onClick={onClick}
      aria-label={ariaLabel}
    >
      <ActionContent icon={icon} trailingIcon={trailingIcon}>{children}</ActionContent>
    </button>
  );
}
