'use client';

import { useMemo, useState, type ReactNode } from 'react';
import type { en } from '@/i18n/en';
import { EmptyState, InlineNotice } from './EmptyState';

export type DataColumn<T> = {
  key: string;
  label: string;
  align?: 'left' | 'right';
  sortValue?: (row: T) => string | number;
  render: (row: T) => ReactNode;
};

export function DataTable<T>({
  copy,
  rows,
  columns,
  rowKey,
  caption,
  pageSize = 15,
  loading = false,
  error = null,
  onRetry,
  emptyTitle,
  emptyDescription,
  emptyAction,
  toolbar,
}: {
  copy: typeof en.nidhi;
  rows: T[];
  columns: DataColumn<T>[];
  rowKey: (row: T) => string;
  caption?: string;
  pageSize?: number;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  toolbar?: ReactNode;
}) {
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);

  const sortedRows = useMemo(() => {
    if (!sortKey) return rows;
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortValue) return rows;
    const getVal = col.sortValue;
    return [...rows].sort((a, b) => {
      const av = getVal(a);
      const bv = getVal(b);
      const cmp = typeof av === 'number' && typeof bv === 'number'
        ? av - bv
        : String(av).localeCompare(String(bv));
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [rows, columns, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sortedRows.slice(start, start + pageSize);
  }, [sortedRows, safePage, pageSize]);

  function toggleSort(key: string) {
    setPage(1);
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  }

  return (
    <div className="nidhi-table-card">
      {toolbar}
      {error && (
        <InlineNotice
          tone="danger"
          message={error}
          action={onRetry ? (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
              {copy.uiContinue}
            </button>
          ) : undefined}
        />
      )}
      {loading ? (
        <div aria-busy="true">
          <div className="skeleton skeleton-text wide" />
          <div className="skeleton skeleton-text" />
          <div className="skeleton skeleton-text short" />
        </div>
      ) : pagedRows.length === 0 ? (
        <EmptyState
          title={emptyTitle ?? copy.uiNoRecords}
          description={emptyDescription}
          action={emptyAction}
        />
      ) : (
        <>
          <div className="nidhi-table-scroll" role="region" aria-label={caption ?? copy.uiOverview} tabIndex={0}>
            <table className="nidhi-table">
              {caption && <caption className="sr-only">{caption}</caption>}
              <thead>
                <tr>
                  {columns.map((col) => {
                    const isSorted = sortKey === col.key;
                    const thClass = col.align === 'right' ? 'nidhi-num' : undefined;
                    return (
                      <th key={col.key} scope="col" className={thClass} aria-sort={isSorted ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                        {col.sortValue ? (
                          <button
                            type="button"
                            className="nidhi-sort-btn"
                            aria-label={`${col.label} — ${isSorted && sortDir === 'asc' ? copy.uiSortDescending : copy.uiSortAscending}`}
                            onClick={() => toggleSort(col.key)}
                          >
                            <span>{col.label}</span>
                            <span className="material-icons-outlined" aria-hidden="true" style={{ fontSize: 16 }}>
                              {isSorted ? (sortDir === 'asc' ? 'arrow_upward' : 'arrow_downward') : 'unfold_more'}
                            </span>
                          </button>
                        ) : col.label}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {pagedRows.map((row) => (
                  <tr key={rowKey(row)}>
                    {columns.map((col) => (
                      <td key={col.key} className={col.align === 'right' ? 'nidhi-num' : undefined}>
                        {col.render(row)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {sortedRows.length > pageSize && (
            <div className="nidhi-pagination">
              <span>
                {copy.uiShowingRange} {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, sortedRows.length)} {copy.uiOf} {sortedRows.length}
              </span>
              <div className="nidhi-pagination__controls">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  {copy.uiPrevious}
                </button>
                <span>{copy.uiPageLabel} {safePage} {copy.uiOf} {totalPages}</span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  {copy.uiNext}
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
