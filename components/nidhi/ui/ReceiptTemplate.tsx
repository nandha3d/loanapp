'use client';

import type { ReactNode } from 'react';
import type { en } from '@/i18n/en';
import { StatusBadge } from './StatusBadge';

export function ReceiptTemplate({
  copy,
  companyName,
  branchName,
  documentType,
  reference,
  effectiveDate,
  status,
  statusLabel,
  summaryItems,
  allocations,
  allocationColumns,
  journalReference,
  footerNote,
}: {
  copy: typeof en.nidhi;
  companyName: string;
  branchName: string;
  documentType: string;
  reference: string;
  effectiveDate: string;
  status: string;
  statusLabel?: string;
  summaryItems: { label: string; value: ReactNode }[];
  allocations?: { id: string; cells: ReactNode[] }[];
  allocationColumns?: string[];
  journalReference?: string | null;
  footerNote?: string;
}) {
  return (
    <article className="nidhi-receipt" aria-label={`${documentType} ${reference}`}>
      <div className="nidhi-receipt__watermark" role="note">
        {copy.demoWatermark}
      </div>
      <header className="nidhi-receipt__header">
        <div>
          <p className="workspace-cell-secondary">{companyName} &middot; {branchName}</p>
          <h2>{documentType}</h2>
          <p className="workspace-cell-secondary">{reference} &middot; {effectiveDate}</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
          <StatusBadge status={status} label={statusLabel} />
          <button
            type="button"
            className="btn btn-secondary btn-sm nidhi-no-print"
            onClick={() => window.print()}
          >
            <span className="material-icons-outlined" aria-hidden="true" style={{ fontSize: 16 }}>print</span>
            <span>{copy.uiPrint}</span>
          </button>
        </div>
      </header>

      <dl className="nidhi-kv-grid">
        {summaryItems.map((item) => (
          <div key={item.label} className="nidhi-kv-item">
            <dt>{item.label}</dt>
            <dd>{item.value}</dd>
          </div>
        ))}
      </dl>

      {allocations && allocationColumns && allocations.length > 0 && (
        <div className="nidhi-table-scroll">
          <table className="nidhi-table">
            <thead>
              <tr>
                {allocationColumns.map((col) => <th key={col} scope="col">{col}</th>)}
              </tr>
            </thead>
            <tbody>
              {allocations.map((row) => (
                <tr key={row.id}>
                  {row.cells.map((cell, idx) => <td key={idx}>{cell}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {(journalReference || footerNote) && (
        <footer className="workspace-cell-secondary" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 'var(--space-sm)' }}>
          {journalReference && <span>{copy.customerJournalReference}: <code>{journalReference}</code></span>}
          {footerNote && <span>{footerNote}</span>}
        </footer>
      )}
    </article>
  );
}
