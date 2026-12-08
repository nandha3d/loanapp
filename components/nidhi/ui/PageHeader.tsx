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
  as = 'h1',
}: {
  title: string;
  subtitle?: string;
  scope?: ReactNode;
  breadcrumbs?: BreadcrumbItem[];
  actions?: ReactNode;
  headingId?: string;
  as?: 'h1' | 'h2';
}) {
  const Heading = as;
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
        <Heading id={headingId} className="nidhi-page-title">{title}</Heading>
        {subtitle && <p className="nidhi-page-subtitle">{subtitle}</p>}
        {scope && <div className="nidhi-page-scope">{scope}</div>}
      </div>
      {actions && <div className="nidhi-page-header__actions">{actions}</div>}
    </header>
  );
}
