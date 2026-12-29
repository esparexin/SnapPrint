'use client';

import React, { useId } from 'react';
import { FieldErrorMessage } from './form-field';

export interface CheckboxFieldProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'id' | 'type'> {
  id?: string;
  label: React.ReactNode;
  alignTop?: boolean;
  error?: string | null;
  inputRef?: React.Ref<HTMLInputElement>;
  rowClassName?: string;
  rowStyle?: React.CSSProperties;
  labelStyle?: React.CSSProperties;
}

export function CheckboxField({
  id: providedId,
  label,
  alignTop = false,
  error,
  inputRef,
  rowClassName,
  rowStyle,
  labelStyle,
  disabled,
  className,
  ...rest
}: CheckboxFieldProps) {
  const generatedId = useId();
  const id = providedId ?? generatedId;
  const hasError = Boolean(error);
  const rowClasses = [
    'sp-check-row',
    alignTop ? 'sp-check-row--top' : '',
    hasError ? 'sp-check-row--invalid' : '',
    rowClassName ?? '',
  ]
    .filter(Boolean)
    .join(' ');
  const inputClasses = ['sp-check-input', className ?? ''].filter(Boolean).join(' ');

  return (
    <div className="sp-field">
      <label
        htmlFor={id}
        className={rowClasses}
        style={{
          ...(disabled ? { cursor: 'not-allowed', opacity: 0.7 } : {}),
          ...rowStyle,
        }}
      >
        <input
          ref={inputRef}
          id={id}
          type="checkbox"
          disabled={disabled}
          aria-invalid={hasError}
          aria-describedby={hasError ? `${id}-error` : undefined}
          className={inputClasses}
          {...rest}
        />
        <span style={labelStyle}>{label}</span>
      </label>
      <FieldErrorMessage id={`${id}-error`} error={error} />
    </div>
  );
}
