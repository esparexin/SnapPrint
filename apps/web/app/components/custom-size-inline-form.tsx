'use client';

import React, { useId, useRef, useState } from 'react';
import { CustomPaperUnit } from '@snapprint/contracts';
import {
  type CustomSizeFieldKey,
  type FieldErrorMap,
  focusFirstInvalidField,
  validateCustomSizeFields,
} from '../../src/form-validation';
import type { CustomSizeDraftValues } from '../../src/printer-custom-size-sync';
import { NumericInputField, SelectField, TextInputField } from './form';
import { inlineCustomBoxStyle, inlineCustomBtnStyle } from './printer-custom-size-styles';

export type { CustomSizeDraftValues };

interface CustomSizeInlineFormProps {
  initialValue?: CustomSizeDraftValues | null;
  onCancel: () => void;
  onSubmit: (values: CustomSizeDraftValues) => void;
}

const CUSTOM_SIZE_ORDER: readonly CustomSizeFieldKey[] = ['name', 'width', 'height'];

export function CustomSizeInlineForm({
  initialValue,
  onCancel,
  onSubmit,
}: CustomSizeInlineFormProps) {
  const idPrefix = useId();
  const [name, setName] = useState(initialValue?.name ?? '');
  const [width, setWidth] = useState(initialValue ? String(initialValue.width) : '');
  const [height, setHeight] = useState(initialValue ? String(initialValue.height) : '');
  const [unit, setUnit] = useState<CustomPaperUnit>(initialValue?.unit ?? 'in');
  const [fieldErrors, setFieldErrors] = useState<FieldErrorMap<CustomSizeFieldKey>>({});
  const fieldRefs = {
    name: useRef<HTMLInputElement | null>(null),
    width: useRef<HTMLInputElement | null>(null),
    height: useRef<HTMLInputElement | null>(null),
  };
  const isEdit = Boolean(initialValue?.id);

  const clearField = (key: CustomSizeFieldKey) =>
    setFieldErrors((p) => (p[key] ? { ...p, [key]: undefined } : p));

  const handleApply = () => {
    const check = validateCustomSizeFields(name, width, height);
    if (!check.ok) {
      setFieldErrors(check.fieldErrors);
      focusFirstInvalidField(CUSTOM_SIZE_ORDER, check.fieldErrors, fieldRefs);
      return;
    }
    setFieldErrors({});
    onSubmit({ id: initialValue?.id, ...check.data, unit });
  };

  return (
    <div style={inlineCustomBoxStyle}>
      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0f172a', marginBottom: '6px' }}>
        {isEdit ? 'Edit Custom Paper Size' : 'Custom Paper Size'}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'flex-start' }}>
        <TextInputField
          id={`${idPrefix}-name`}
          type="text"
          label="Format Name"
          compact
          maxLength={64}
          value={name}
          onChange={(e) => (setName(e.target.value), clearField('name'))}
          error={fieldErrors.name}
          inputRef={fieldRefs.name}
          placeholder="12×18 Poster"
          wrapperStyle={{ flex: '1 1 150px', minWidth: '140px' }}
        />
        <NumericInputField
          id={`${idPrefix}-w`}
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
          wrapperStyle={{ width: '96px' }}
        />
        <NumericInputField
          id={`${idPrefix}-h`}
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
          wrapperStyle={{ width: '96px' }}
        />
        <SelectField
          id={`${idPrefix}-unit`}
          label="Unit"
          compact
          value={unit}
          onChange={(e) => setUnit(e.target.value as CustomPaperUnit)}
          wrapperStyle={{ width: '132px' }}
        >
          <option value="in">Inches</option>
          <option value="mm">Millimetres</option>
          <option value="cm">Centimetres</option>
        </SelectField>
        <div style={{ display: 'flex', gap: '6px', marginTop: '1.375rem' }}>
          <button type="button" onClick={onCancel} style={inlineCustomBtnStyle(false)}>
            Cancel
          </button>
          <button type="button" onClick={handleApply} style={inlineCustomBtnStyle(true)}>
            {isEdit ? 'Save Size' : 'Add Size'}
          </button>
        </div>
      </div>
    </div>
  );
}
