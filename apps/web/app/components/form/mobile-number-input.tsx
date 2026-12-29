'use client';

import React, { useId } from 'react';
import { extractIndianMobileDigits, sanitizeIndianMobileInput } from '@snapprint/domain';
import { buildFieldDescribedBy, FormField } from './form-field';

export interface MobileNumberInputProps {
  id?: string;
  label?: React.ReactNode;
  value: string;
  onChange: (digits: string) => void;
  onBlur?: () => void;
  required?: boolean;
  optional?: boolean;
  disabled?: boolean;
  placeholder?: string;
  hint?: React.ReactNode;
  error?: string | null;
  enterKeyHint?: React.InputHTMLAttributes<HTMLInputElement>['enterKeyHint'];
  autoComplete?: string;
  inputRef?: React.Ref<HTMLInputElement>;
  wrapperClassName?: string;
  wrapperStyle?: React.CSSProperties;
}

export function MobileNumberInput({
  id: providedId,
  label = 'Mobile Number',
  value,
  onChange,
  onBlur,
  required = false,
  optional = false,
  disabled = false,
  placeholder = '9876512340',
  hint,
  error,
  enterKeyHint = 'done',
  autoComplete = 'tel-national',
  inputRef,
  wrapperClassName,
  wrapperStyle,
}: MobileNumberInputProps) {
  const generatedId = useId();
  const id = providedId ?? generatedId;
  const hasError = Boolean(error);
  const describedBy = buildFieldDescribedBy(id, Boolean(hint), hasError);
  const displayValue = value.trim().startsWith('+')
    ? (extractIndianMobileDigits(value) ?? sanitizeIndianMobileInput(value))
    : value;

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text');
    if (!pasted) return;
    e.preventDefault();
    onChange(sanitizeIndianMobileInput(pasted));
  };

  return (
    <FormField
      id={id}
      label={label}
      required={required}
      optional={optional}
      hint={hint}
      error={error}
      className={wrapperClassName}
      style={wrapperStyle}
    >
      <div
        className="sp-phone-group"
        data-invalid={hasError ? 'true' : undefined}
        data-disabled={disabled ? 'true' : undefined}
      >
        <span aria-hidden="true" className="sp-phone-prefix">
          +91
        </span>
        <input
          ref={inputRef}
          id={id}
          type="tel"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={10}
          autoComplete={autoComplete}
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint={enterKeyHint}
          required={required}
          disabled={disabled}
          value={displayValue}
          onChange={(e) => onChange(sanitizeIndianMobileInput(e.target.value))}
          onPaste={handlePaste}
          onBlur={onBlur}
          placeholder={placeholder}
          aria-invalid={hasError}
          aria-describedby={describedBy}
          className="sp-control sp-phone-input"
        />
      </div>
    </FormField>
  );
}
