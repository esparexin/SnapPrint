'use client';

import React, { useEffect, useState } from 'react';

export interface ControlledNumericInputProps {
  id?: string;
  value: number | string | undefined;
  onChange: (value: number | string) => void;
  allowDecimals?: boolean;
  maxDecimalPlaces?: number;
  min?: number;
  max?: number;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  style?: React.CSSProperties;
  className?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
  inputRef?: React.Ref<HTMLInputElement>;
}

export function normalizeLeadingNumericZeros(raw: string, allowDecimals: boolean): string {
  if (!raw) return '';
  if (!allowDecimals) return raw.replace(/^0+(?=\d)/, '');
  const dotIdx = raw.indexOf('.');
  if (dotIdx === -1) return raw.replace(/^0+(?=\d)/, '');
  const intPart = raw.slice(0, dotIdx);
  const decPart = raw.slice(dotIdx + 1);
  if (intPart.length <= 1) return raw;
  return `${intPart.replace(/^0+(?=\d)/, '')}.${decPart}`;
}

export function parseNumericInputChange(
  rawInput: string,
  allowDecimals: boolean,
  maxDecimalPlaces?: number
): { accepted: false } | { accepted: true; text: string; emitted?: number | '' } {
  const raw = rawInput.trim();
  if (raw === '') return { accepted: true, text: '', emitted: '' };
  const regex = allowDecimals ? /^[0-9]*\.?[0-9]*$/ : /^[0-9]*$/;
  if (!regex.test(raw)) return { accepted: false };
  if (allowDecimals && maxDecimalPlaces !== undefined) {
    const dotIdx = raw.indexOf('.');
    if (dotIdx !== -1 && raw.length - dotIdx - 1 > maxDecimalPlaces) return { accepted: false };
  }
  const text = normalizeLeadingNumericZeros(raw, allowDecimals);
  if (text === '.') return { accepted: true, text };
  const parsed = allowDecimals ? parseFloat(text) : parseInt(text, 10);
  return { accepted: true, text, ...(isNaN(parsed) ? {} : { emitted: parsed }) };
}

export function finalizeNumericInputBlur(
  text: string,
  allowDecimals: boolean,
  min?: number,
  max?: number
): { text: string; emitted: number | '' } {
  const trimmed = text.trim();
  if (trimmed === '' || trimmed === '.') return { text: '', emitted: '' };
  let parsed = allowDecimals ? parseFloat(trimmed) : parseInt(trimmed, 10);
  if (isNaN(parsed)) return { text: '', emitted: '' };
  if (min !== undefined && parsed < min) parsed = min;
  if (max !== undefined && parsed > max) parsed = max;
  return { text: String(parsed), emitted: parsed };
}

export function ControlledNumericInput({
  id,
  value,
  onChange,
  allowDecimals = false,
  maxDecimalPlaces,
  min,
  max,
  placeholder,
  required,
  disabled,
  style,
  className,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedby,
  'aria-invalid': ariaInvalid,
  inputRef,
}: ControlledNumericInputProps) {
  const [text, setText] = useState<string>(() => {
    if (value === undefined || value === null || value === '') return '';
    return String(value);
  });

  useEffect(() => {
    const stringVal = value === undefined || value === null || value === '' ? '' : String(value);
    setText((prev) => {
      if (stringVal === '') return prev === '.' ? prev : '';
      if (prev !== '' && parseFloat(prev) === parseFloat(stringVal)) {
        return prev;
      }
      return stringVal;
    });
  }, [value]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const res = parseNumericInputChange(e.target.value, allowDecimals, maxDecimalPlaces);
    if (!res.accepted) return;
    setText(res.text);
    if (res.emitted !== undefined) onChange(res.emitted);
  };

  const handleBlur = () => {
    const res = finalizeNumericInputBlur(text, allowDecimals, min, max);
    setText(res.text);
    onChange(res.emitted);
  };

  return (
    <input
      ref={inputRef}
      id={id}
      type="text"
      inputMode={allowDecimals ? 'decimal' : 'numeric'}
      autoComplete="off"
      value={text}
      onChange={handleChange}
      onBlur={handleBlur}
      onWheel={(e) => e.currentTarget.blur()}
      placeholder={placeholder}
      required={required}
      disabled={disabled}
      style={style}
      className={className}
      aria-label={ariaLabel}
      aria-describedby={ariaDescribedby}
      aria-invalid={ariaInvalid}
    />
  );
}
