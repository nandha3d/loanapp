'use client';

import React, { useEffect, useState } from 'react';

/** Formats a numeric string with Indian comma grouping (e.g. 100000 -> 1,00,000). */
export function formatIndianInputNumber(raw: string | number): string {
  const str = String(raw ?? '').replace(/,/g, '').trim();
  if (!str) return '';
  const match = str.match(/^(\d*)(\.(\d{0,2}))?/);
  if (!match) return '';
  const intPart = match[1] ?? '';
  const hasDot = str.includes('.');
  const decPart = match[3] ?? '';
  const formattedInt = intPart ? Number(intPart).toLocaleString('en-IN') : '0';
  return hasDot ? `${formattedInt}.${decPart}` : formattedInt;
}

export default function IndianCurrencyInput({
  value,
  onValueChange,
  currencySymbol = '₹',
  name,
  min = 0,
  placeholder,
  required,
  className = 'form-control',
}: {
  value: number | string;
  onValueChange: (numericValue: number, rawString: string) => void;
  currencySymbol?: string;
  name?: string;
  min?: number;
  placeholder?: string;
  required?: boolean;
  className?: string;
}) {
  const [display, setDisplay] = useState<string>(() =>
    value === '' || value === null || value === undefined ? '' : formatIndianInputNumber(value),
  );

  useEffect(() => {
    const cleanProp = String(value ?? '').replace(/,/g, '').trim();
    const cleanDisplay = display.replace(/,/g, '').trim();
    if (cleanProp !== cleanDisplay) {
      setDisplay(cleanProp === '' ? '' : formatIndianInputNumber(cleanProp));
    }
  }, [value, display]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/,/g, '').replace(/[^\d.]/g, '');
    const parts = raw.split('.');
    const normalized = parts.length > 1 ? `${parts[0]}.${parts.slice(1).join('').slice(0, 2)}` : raw;
    if (normalized === '') {
      setDisplay('');
      onValueChange(min > 0 ? 0 : 0, '');
      return;
    }
    setDisplay(formatIndianInputNumber(normalized));
    const parsed = Number(normalized);
    onValueChange(Number.isFinite(parsed) ? parsed : 0, normalized);
  };

  const numericString = display.replace(/,/g, '');

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'stretch',
        border: '1px solid var(--border)',
        borderRadius: '8px',
        background: 'var(--surface)',
        overflow: 'hidden',
      }}
    >
      <span
        aria-hidden="true"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '0 10px',
          background: 'var(--bg)',
          borderRight: '1px solid var(--border)',
          color: 'var(--text-secondary)',
          fontWeight: 700,
          fontSize: '0.92rem',
          userSelect: 'none',
        }}
      >
        {currencySymbol}
      </span>
      <input
        type="text"
        inputMode="decimal"
        className={className}
        style={{ border: 'none', borderRadius: 0, boxShadow: 'none', flex: 1, minWidth: 0 }}
        value={display}
        onChange={handleChange}
        placeholder={placeholder}
        required={required}
      />
      {name ? <input type="hidden" name={name} value={numericString} /> : null}
    </div>
  );
}
