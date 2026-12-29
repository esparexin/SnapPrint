'use client';

import React, { useId } from 'react';
import { buildFieldDescribedBy, FormField } from './form-field';

export interface TextareaFieldProps
  extends Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'id' | 'className'> {
  id?: string;
  label: React.ReactNode;
  srOnlyLabel?: boolean;
  optional?: boolean;
  hint?: React.ReactNode;
  hintPosition?: 'above' | 'below';
  error?: string | null;
  textareaClassName?: string;
  wrapperClassName?: string;
  wrapperStyle?: React.CSSProperties;
  inputRef?: React.Ref<HTMLTextAreaElement>;
}

export function TextareaField({
  id: providedId,
  label,
  srOnlyLabel = false,
  required = false,
  optional = false,
  hint,
  hintPosition = 'below',
  error,
  textareaClassName,
  wrapperClassName,
  wrapperStyle,
  inputRef,
  rows = 3,
  ...rest
}: TextareaFieldProps) {
  const generatedId = useId();
  const id = providedId ?? generatedId;
  const hasError = Boolean(error);
  const describedBy = buildFieldDescribedBy(id, Boolean(hint), hasError);
  const classes = ['sp-control', 'sp-textarea', textareaClassName ?? ''].filter(Boolean).join(' ');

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
      <textarea
        ref={inputRef}
        id={id}
        rows={rows}
        required={required}
        aria-invalid={hasError}
        aria-describedby={describedBy}
        className={classes}
        {...rest}
      />
    </FormField>
  );
}
