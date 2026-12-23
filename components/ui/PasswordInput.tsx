'use client';

import { useState } from 'react';
import type { CSSProperties, InputHTMLAttributes } from 'react';

type PasswordInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  wrapperClassName?: string;
  wrapperStyle?: CSSProperties;
  toggleStyle?: CSSProperties;
  prefixIcon?: string;
  prefixStyle?: CSSProperties;
};

export default function PasswordInput({
  wrapperClassName,
  wrapperStyle,
  toggleStyle,
  prefixIcon,
  prefixStyle,
  className,
  style,
  disabled,
  ...props
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const hasPrefix = Boolean(prefixIcon);
  const inputClasses = [
    className,
    'password-input-field',
    hasPrefix ? 'password-input-field--with-prefix' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const wrapClasses = ['password-input-wrap', wrapperClassName].filter(Boolean).join(' ');

  return (
    <div className={wrapClasses} style={wrapperStyle}>
      {prefixIcon && (
        <span className="material-icons-outlined password-input-prefix" style={prefixStyle}>
          {prefixIcon}
        </span>
      )}
      <input
        {...props}
        disabled={disabled}
        type={visible ? 'text' : 'password'}
        className={inputClasses}
        style={style}
      />
      <button
        type="button"
        onClick={() => setVisible((next) => !next)}
        disabled={disabled}
        aria-label={visible ? 'Hide password' : 'Show password'}
        title={visible ? 'Hide password' : 'Show password'}
        className="password-input-toggle"
        style={toggleStyle}
      >
        <span className="material-icons-outlined password-input-toggle-icon">
          {visible ? 'visibility_off' : 'visibility'}
        </span>
      </button>
    </div>
  );
}
