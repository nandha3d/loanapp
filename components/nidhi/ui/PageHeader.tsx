import Link from 'next/link';
import type { ReactNode } from 'react';

export type BreadcrumbItem = {
  label: string;
  href?: string;
};

export function PageHeader({
  title,
  subtitle,
  scope,
  breadcrumbs,
  actions,
  headingId,
}: {
  title: string;
  subtitle?: string;
  scope?: ReactNode;
  breadcrumbs?: BreadcrumbItem[];
  actions?: ReactNode;
  headingId?: string;
}) {
  return (
    <header className="nidhi-page-header">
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
        <h1 id={headingId} className="nidhi-page-title">{title}</h1>
        {subtitle && <p className="nidhi-page-subtitle">{subtitle}</p>}
        {scope && <div className="nidhi-page-scope">{scope}</div>}
      </div>
      {actions && <div className="nidhi-page-header__actions">{actions}</div>}
    </header>
  );
}
