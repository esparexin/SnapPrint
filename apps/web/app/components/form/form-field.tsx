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

export function FieldErrorMessage({ id, error }: { id: string; error?: string | null }) {
  if (!error) return null;
  return (
    <div id={id} role="alert" className="sp-field-error">
      <svg
        width="13"
        height="13"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="sp-field-error-icon"
      >
        <circle cx="12" cy="12" r="10" />
        <line x1="12" y1="8" x2="12" y2="12" />
        <line x1="12" y1="16" x2="12.01" y2="16" />
      </svg>
      <span>{error}</span>
    </div>
  );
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
      <FieldErrorMessage id={`${id}-error`} error={error} />
    </div>
  );
}
