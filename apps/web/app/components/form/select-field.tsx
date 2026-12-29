'use client';

import React, { useId } from 'react';
import { buildFieldDescribedBy, FormField } from './form-field';

export interface SelectFieldProps
  extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'id' | 'className'> {
  id?: string;
  label: React.ReactNode;
  srOnlyLabel?: boolean;
  optional?: boolean;
  hint?: React.ReactNode;
  hintPosition?: 'above' | 'below';
  error?: string | null;
  compact?: boolean;
  selectClassName?: string;
  wrapperClassName?: string;
  wrapperStyle?: React.CSSProperties;
  inputRef?: React.Ref<HTMLSelectElement>;
}

export function SelectField({
  id: providedId,
  label,
  srOnlyLabel = false,
  required = false,
  optional = false,
  hint,
  hintPosition = 'below',
  error,
  compact = false,
  selectClassName,
  wrapperClassName,
  wrapperStyle,
  inputRef,
  children,
  ...rest
}: SelectFieldProps) {
  const generatedId = useId();
  const id = providedId ?? generatedId;
  const hasError = Boolean(error);
  const describedBy = buildFieldDescribedBy(id, Boolean(hint), hasError);
  const classes = [
    'sp-control',
    'sp-select',
    compact ? 'sp-control--compact' : '',
    selectClassName ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <FormField
      id={id}
      label={label}
      srOnlyLabel={srOnlyLabel}
      required={required}
      optional={optional}
      hint={hint}
      hintPosition={hintPosition}
      error={error}
      className={wrapperClassName}
      style={wrapperStyle}
    >
      <select
        ref={inputRef}
        id={id}
        required={required}
        aria-invalid={hasError}
        aria-describedby={describedBy}
        className={classes}
        {...rest}
      >
        {children}
      </select>
    </FormField>
  );
}
