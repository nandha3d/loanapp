'use client';

import { useMemo, useState } from 'react';

export type EntityOption = {
  id: string;
  label: string;
  sublabel?: string;
  disabled?: boolean;
  disabledReason?: string;
};

export function EntityPicker({
  name,
  label,
  value,
  onChange,
  options,
  placeholder,
  searchPlaceholder,
  required = false,
  disabled = false,
}: {
  name: string;
  label: string;
  value: string;
  onChange: (id: string) => void;
  options: EntityOption[];
  placeholder: string;
  searchPlaceholder?: string;
  required?: boolean;
  disabled?: boolean;
}) {
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.sublabel?.toLowerCase().includes(q) ?? false) ||
        opt.id === value,
    );
  }, [options, query, value]);

  const selected = options.find((opt) => opt.id === value);

  return (
    <div className="workspace-field">
      <label htmlFor={`picker-${name}`} style={{ fontSize: '0.875rem', fontWeight: 500, color: 'var(--text-secondary)' }}>
        {label}
      </label>
      {options.length > 6 && searchPlaceholder && (
        <input
          type="search"
          className="form-control"
          placeholder={searchPlaceholder}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          disabled={disabled}
          aria-label={`${label} — ${searchPlaceholder}`}
        />
      )}
      <select
        id={`picker-${name}`}
        name={name}
        className="form-control"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        disabled={disabled}
      >
        <option value="">{placeholder}</option>
        {filtered.map((opt) => (
          <option key={opt.id} value={opt.id} disabled={opt.disabled}>
            {opt.label}{opt.sublabel ? ` · ${opt.sublabel}` : ''}{opt.disabled && opt.disabledReason ? ` (${opt.disabledReason})` : ''}
          </option>
        ))}
      </select>
      {selected?.disabledReason && (
        <span className="workspace-cell-secondary">{selected.disabledReason}</span>
      )}
    </div>
  );
}
