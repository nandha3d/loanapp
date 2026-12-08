'use client';

import type { ReactNode } from 'react';
import type { en } from '@/i18n/en';

export type FilterOption = {
  value: string;
  label: string;
};

export type FilterSelect = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: FilterOption[];
};

export function FilterBar({
  copy,
  search,
  onSearchChange,
  searchPlaceholder,
  selects = [],
  onClear,
  activeFilterCount = 0,
  rightSlot,
}: {
  copy: typeof en.nidhi;
  search?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  selects?: FilterSelect[];
  onClear?: () => void;
  activeFilterCount?: number;
  rightSlot?: ReactNode;
}) {
  return (
    <div className="nidhi-filter-bar">
      {onSearchChange && (
        <div className="nidhi-filter-bar__search">
          <span className="material-icons-outlined" aria-hidden="true">search</span>
          <input
            type="search"
            className="form-control"
            value={search ?? ''}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder ?? copy.uiSearchPlaceholder}
            aria-label={searchPlaceholder ?? copy.uiSearchPlaceholder}
          />
        </div>
      )}
      {selects.map((sel) => (
        <select
          key={sel.id}
          aria-label={sel.label}
          className="form-control nidhi-filter-bar__control"
          value={sel.value}
          onChange={(e) => sel.onChange(e.target.value)}
        >
          {sel.options.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      ))}
      {onClear && activeFilterCount > 0 && (
        <button type="button" className="btn btn-secondary btn-sm" onClick={onClear}>
          {copy.uiClearFilters} ({activeFilterCount})
        </button>
      )}
      {rightSlot}
    </div>
  );
}
