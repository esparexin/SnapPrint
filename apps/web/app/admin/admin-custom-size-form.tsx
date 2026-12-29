'use client';

import React, { useRef, useState } from 'react';
import {
  type CustomSizeFieldKey,
  type FieldErrorMap,
  focusFirstInvalidField,
  validateCustomSizeFields,
} from '../../src/form-validation';
import { FormAlert, NumericInputField, SelectField, TextInputField } from '../components/form';
import { adminBtnPrimary, adminGridStyle } from './admin-printer-styles';

interface AdminCustomSizeFormProps {
  printerId: string;
  saving: boolean;
  onCreateCustomSize: (payload: {
    name: string;
    width: number;
    height: number;
    unit: 'mm' | 'in';
  }) => Promise<boolean | void>;
}

const CUSTOM_SIZE_ORDER: readonly CustomSizeFieldKey[] = ['name', 'width', 'height'];

export function AdminCustomSizeForm({
  printerId,
  saving,
  onCreateCustomSize,
}: AdminCustomSizeFormProps) {
  const [name, setName] = useState('');
  const [width, setWidth] = useState('');
  const [height, setHeight] = useState('');
  const [unit, setUnit] = useState<'in' | 'mm'>('in');
  const [fieldErrors, setFieldErrors] = useState<FieldErrorMap<CustomSizeFieldKey>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const fieldRefs = {
    name: useRef<HTMLInputElement | null>(null),
    width: useRef<HTMLInputElement | null>(null),
    height: useRef<HTMLInputElement | null>(null),
  };

  const clearField = (key: CustomSizeFieldKey) =>
    setFieldErrors((p) => (p[key] ? { ...p, [key]: undefined } : p));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    const check = validateCustomSizeFields(name, width, height);
    if (!check.ok) {
      setFieldErrors(check.fieldErrors);
      focusFirstInvalidField(CUSTOM_SIZE_ORDER, check.fieldErrors, fieldRefs);
      return;
    }
    setFieldErrors({});
    try {
      const result = await onCreateCustomSize({ ...check.data, unit });
      if (result !== false) {
        setName('');
        setWidth('');
        setHeight('');
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to create custom paper size.');
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      style={{
        backgroundColor: '#f8fafc',
        padding: '10px',
        borderRadius: '8px',
        border: '1px solid #e2e8f0',
      }}
    >
      <FormAlert message={submitError} style={{ marginBottom: '8px' }} />
      <div style={{ ...adminGridStyle(110), alignItems: 'start' }}>
        <TextInputField
          id={`cps-name-${printerId}`}
          type="text"
          label="Custom Name"
          compact
          maxLength={64}
          value={name}
          onChange={(e) => (setName(e.target.value), clearField('name'))}
          error={fieldErrors.name}
          inputRef={fieldRefs.name}
          placeholder="12x18 Poster"
          required
        />
        <NumericInputField
          id={`cps-w-${printerId}`}
          label="Width"
          compact
          allowDecimals
          min={0.1}
          max={2000}
          value={width}
          onChange={(v) => (setWidth(String(v)), clearField('width'))}
          error={fieldErrors.width}
          inputRef={fieldRefs.width}
          placeholder="12"
          required
        />
        <NumericInputField
          id={`cps-h-${printerId}`}
          label="Height"
          compact
          allowDecimals
          min={0.1}
          max={2000}
          value={height}
          onChange={(v) => (setHeight(String(v)), clearField('height'))}
          error={fieldErrors.height}
          inputRef={fieldRefs.height}
          placeholder="18"
          required
        />
        <SelectField
          id={`cps-u-${printerId}`}
          label="Unit"
          compact
          value={unit}
          onChange={(e) => setUnit(e.target.value as 'in' | 'mm')}
        >
          <option value="in">Inches (in)</option>
          <option value="mm">Millimeters (mm)</option>
        </SelectField>
        <button
          type="submit"
          disabled={saving}
          style={{ ...adminBtnPrimary(saving), marginTop: '20px' }}
        >
          {saving ? 'Adding...' : 'Add Custom Size'}
        </button>
      </div>
    </form>
  );
}
