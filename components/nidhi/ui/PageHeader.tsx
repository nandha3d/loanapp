import Link from 'next/link';
import type { ReactNode } from 'react';
import type { UiSize } from './uiTypes';

export type BreadcrumbItem = {
  label: string;
  href?: string;
};

export type PageHeaderVariant = 'standard' | 'banner' | 'hero';

export function PageHeader({
  title,
  subtitle,
  scope,
  breadcrumbs,
  leading,
  actions,
  illustration,
  headingId,
  as = 'h1',
  variant = 'standard',
  size = 'md',
}: {
  title: string;
  subtitle?: string;
  scope?: ReactNode;
  breadcrumbs?: BreadcrumbItem[];
  leading?: ReactNode;
  actions?: ReactNode;
  illustration?: ReactNode;
  headingId?: string;
  as?: 'h1' | 'h2';
  variant?: PageHeaderVariant;
  size?: UiSize;
}) {
  const Heading = as;
  const classes = [
    'nidhi-page-header',
    `nidhi-page-header--${variant}`,
    `nidhi-page-header--${size}`,
    leading ? 'nidhi-page-header--with-leading' : '',
  ].filter(Boolean).join(' ');

  return (
    <header className={classes}>
      {leading && <div className="nidhi-page-header__leading">{leading}</div>}
      <div className="nidhi-page-header__main">
        {breadcrumbs && breadcrumbs.length > 0 && (
          <nav className="nidhi-breadcrumbs" aria-label={title}>
            {breadcrumbs.map((item, idx) => (
              <span key={`${item.label}-${idx}`}>
                {idx > 0 && <span aria-hidden="true"> / </span>}
                {item.href ? <Link href={item.href}>{item.label}</Link> : <span>{item.label}</span>}
              </span>
            ))}
          </nav>
        )}
        <Heading id={headingId} className="nidhi-page-title">{title}</Heading>
        {subtitle && <p className="nidhi-page-subtitle">{subtitle}</p>}
        {scope && <div className="nidhi-page-scope">{scope}</div>}
      </div>
      {(actions || illustration) && (
        <div className="nidhi-page-header__aside">
          {illustration && <div className="nidhi-page-header__illustration">{illustration}</div>}
          {actions && <div className="nidhi-page-header__actions">{actions}</div>}
        </div>
      )}
    </header>
  );
}
