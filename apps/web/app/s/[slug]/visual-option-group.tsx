'use client';

import React, { useId, useRef } from 'react';
import { resolveRadioGroupKeyIndex } from './document-options-helpers';

export interface VisualOptionItem<T extends string> {
  value: T;
  label: string;
  description?: string;
  icon?: React.ReactNode;
  disabled?: boolean;
}

interface VisualOptionGroupProps<T extends string> {
  label: string;
  value: T;
  options: readonly VisualOptionItem<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
  columns?: 2 | 3 | 4 | 'stack' | 'auto';
  layout?: 'row' | 'tile';
  className?: string;
  hideLabel?: boolean;
}

const GRID_CLASS: Record<NonNullable<VisualOptionGroupProps<string>['columns']>, string> = {
  2: 'sf-option-grid sf-option-grid--2',
  3: 'sf-option-grid sf-option-grid--3',
  4: 'sf-option-grid sf-option-grid--4',
  stack: 'sf-option-grid sf-option-grid--stack',
  auto: 'sf-option-grid sf-option-grid--auto',
};

export function VisualOptionGroup<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled = false,
  columns = 'auto',
  layout = 'row',
  className,
  hideLabel = false,
}: VisualOptionGroupProps<T>) {
  const labelId = useId();
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const disabledFlags = options.map((o) => disabled || Boolean(o.disabled));
  const selectedIdx = options.findIndex((o, i) => o.value === value && !disabledFlags[i]);
  const tabbableIdx = selectedIdx >= 0 ? selectedIdx : disabledFlags.findIndex((d) => !d);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (disabled) return;
    const nextIdx = resolveRadioGroupKeyIndex(e.key, index, disabledFlags);
    if (nextIdx >= 0 && options[nextIdx]) {
      e.preventDefault();
      btnRefs.current[nextIdx]?.focus();
      onChange(options[nextIdx].value);
    }
  };

  return (
    <div className={className}>
      {!hideLabel && (
        <span id={labelId} className="sf-field-label">
          {label}
        </span>
      )}
      <div
        role="radiogroup"
        aria-label={label}
        aria-labelledby={hideLabel ? undefined : labelId}
        className={GRID_CLASS[columns]}
      >
        {options.map((option, index) => {
          const isDisabled = disabledFlags[index] ?? false;
          const isSelected = option.value === value;
          const cardCls = [
            'sf-option-card',
            layout === 'tile' ? 'sf-option-card--tile' : '',
            isSelected ? 'sf-option-card--active' : '',
          ]
            .filter(Boolean)
            .join(' ');
          return (
            <button
              key={option.value}
              ref={(el) => {
                btnRefs.current[index] = el;
              }}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={isDisabled}
              tabIndex={isDisabled ? -1 : index === tabbableIdx ? 0 : -1}
              onClick={() => !isDisabled && onChange(option.value)}
              onKeyDown={(e) => handleKeyDown(e, index)}
              className={cardCls}
            >
              {option.icon && (
                <span aria-hidden="true" className="sf-option-symbol">
                  {option.icon}
                </span>
              )}
              <span className="sf-option-text">
                <span className="sf-option-label">{option.label}</span>
                {option.description && <span className="sf-option-desc">{option.description}</span>}
              </span>
              {isSelected && (
                <span aria-hidden="true" className="sf-option-check">
                  <svg
                    width="11"
                    height="11"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
