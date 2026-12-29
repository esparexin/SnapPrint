'use client';

import React, { useId } from 'react';

export interface CheckboxFieldProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'id' | 'type'> {
  id?: string;
  label: React.ReactNode;
  alignTop?: boolean;
  rowClassName?: string;
  rowStyle?: React.CSSProperties;
  labelStyle?: React.CSSProperties;
}

export function CheckboxField({
  id: providedId,
  label,
  alignTop = false,
  rowClassName,
  rowStyle,
  labelStyle,
  disabled,
  className,
  ...rest
}: CheckboxFieldProps) {
  const generatedId = useId();
  const id = providedId ?? generatedId;
  const rowClasses = ['sp-check-row', alignTop ? 'sp-check-row--top' : '', rowClassName ?? '']
    .filter(Boolean)
    .join(' ');
  const inputClasses = ['sp-check-input', className ?? ''].filter(Boolean).join(' ');

  return (
    <label
      htmlFor={id}
      className={rowClasses}
      style={{
        ...(disabled ? { cursor: 'not-allowed', opacity: 0.7 } : {}),
        ...rowStyle,
      }}
    >
      <input id={id} type="checkbox" disabled={disabled} className={inputClasses} {...rest} />
      <span style={labelStyle}>{label}</span>
    </label>
  );
}
