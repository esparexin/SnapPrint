'use client';

import React, { useId } from 'react';
import { buildFieldDescribedBy, FormField } from './form-field';

export interface TextInputFieldProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'id' | 'className'> {
  id?: string;
  label: React.ReactNode;
  srOnlyLabel?: boolean;
  optional?: boolean;
  hint?: React.ReactNode;
  hintPosition?: 'above' | 'below';
  error?: string | null;
  compact?: boolean;
  otp?: boolean;
  inputClassName?: string;
  wrapperClassName?: string;
  wrapperStyle?: React.CSSProperties;
  inputRef?: React.Ref<HTMLInputElement>;
}

export function TextInputField({
  id: providedId,
  label,
  srOnlyLabel = false,
  required = false,
  optional = false,
  hint,
  hintPosition = 'below',
  error,
  compact = false,
  otp = false,
  inputClassName,
  wrapperClassName,
  wrapperStyle,
  inputRef,
  type = 'text',
  autoCorrect,
  autoCapitalize,
  spellCheck,
  ...rest
}: TextInputFieldProps) {
  const generatedId = useId();
  const id = providedId ?? generatedId;
  const hasError = Boolean(error);
  const describedBy = buildFieldDescribedBy(id, Boolean(hint), hasError);
  const isIdentifierType = type === 'email' || type === 'search' || type === 'url';

  const classes = [
    'sp-control',
    compact ? 'sp-control--compact' : '',
    otp ? 'sp-control--otp' : '',
    inputClassName ?? '',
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
      <input
        ref={inputRef}
        id={id}
        type={type}
        required={required}
        autoCorrect={autoCorrect ?? (isIdentifierType ? 'off' : undefined)}
        autoCapitalize={autoCapitalize ?? (isIdentifierType ? 'none' : undefined)}
        spellCheck={spellCheck ?? (isIdentifierType ? false : undefined)}
        aria-invalid={hasError}
        aria-describedby={describedBy}
        className={classes}
        {...rest}
      />
    </FormField>
  );
}
