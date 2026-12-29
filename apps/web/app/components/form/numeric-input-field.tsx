'use client';

import React, { useId } from 'react';
import { ControlledNumericInput, ControlledNumericInputProps } from '../controlled-numeric-input';
import { buildFieldDescribedBy, FormField } from './form-field';

export interface NumericInputFieldProps
  extends Omit<ControlledNumericInputProps, 'id' | 'aria-describedby' | 'aria-invalid'> {
  id?: string;
  label: React.ReactNode;
  srOnlyLabel?: boolean;
  optional?: boolean;
  hint?: React.ReactNode;
  hintPosition?: 'above' | 'below';
  error?: string | null;
  compact?: boolean;
  wrapperClassName?: string;
  wrapperStyle?: React.CSSProperties;
  inputRef?: React.Ref<HTMLInputElement>;
}

export function NumericInputField({
  id: providedId,
  label,
  srOnlyLabel = false,
  required = false,
  optional = false,
  hint,
  hintPosition = 'below',
  error,
  compact = false,
  className,
  wrapperClassName,
  wrapperStyle,
  inputRef,
  ...rest
}: NumericInputFieldProps) {
  const generatedId = useId();
  const id = providedId ?? generatedId;
  const hasError = Boolean(error);
  const describedBy = buildFieldDescribedBy(id, Boolean(hint), hasError);
  const classes = ['sp-control', compact ? 'sp-control--compact' : '', className ?? '']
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
      <ControlledNumericInput
        inputRef={inputRef}
        id={id}
        required={required}
        className={classes}
        aria-invalid={hasError}
        aria-describedby={describedBy}
        {...rest}
      />
    </FormField>
  );
}
