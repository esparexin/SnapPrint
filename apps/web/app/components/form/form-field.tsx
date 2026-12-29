'use client';

import React from 'react';

export interface FormFieldProps {
  id: string;
  label: React.ReactNode;
  srOnlyLabel?: boolean;
  required?: boolean;
  optional?: boolean;
  hint?: React.ReactNode;
  hintPosition?: 'above' | 'below';
  error?: string | null;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}

export function buildFieldDescribedBy(
  id: string,
  hasHint: boolean,
  hasError: boolean
): string | undefined {
  const ids: string[] = [];
  if (hasHint) ids.push(`${id}-hint`);
  if (hasError) ids.push(`${id}-error`);
  return ids.length > 0 ? ids.join(' ') : undefined;
}

export function FormField({
  id,
  label,
  srOnlyLabel = false,
  required = false,
  optional = false,
  hint,
  hintPosition = 'below',
  error,
  className,
  style,
  children,
}: FormFieldProps) {
  const hintNode = hint ? (
    <p id={`${id}-hint`} className="sp-field-hint">
      {hint}
    </p>
  ) : null;

  return (
    <div className={className ? `sp-field ${className}` : 'sp-field'} style={style}>
      <label htmlFor={id} className={srOnlyLabel ? 'sr-only' : 'sp-field-label'}>
        <span>{label}</span>
        {!srOnlyLabel && required && (
          <span aria-hidden="true" className="sp-field-req">
            *
          </span>
        )}
        {!srOnlyLabel && !required && optional && <span className="sp-field-opt">(Optional)</span>}
      </label>
      {hintPosition === 'above' && hintNode}
      {children}
      {hintPosition === 'below' && hintNode}
      {error && (
        <div id={`${id}-error`} role="alert" className="sp-field-error">
          {error}
        </div>
      )}
    </div>
  );
}
