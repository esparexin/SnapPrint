'use client';

import React from 'react';
import { MobileNumberInput, TextInputField } from './form';

interface ShopDetailsFormFieldsProps {
  name: string;
  slug: string;
  city: string;
  phone: string;
  tagline: string;
  isSlugTouched?: boolean;
  slugSanity: { valid: boolean; reason?: string } | null;
  onNameChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onSlugChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onAutoGenerateSlug?: () => void;
  onCityChange: (val: string) => void;
  onPhoneChange: (val: string) => void;
  onTaglineChange: (val: string) => void;
}

export function ShopDetailsFormFields({
  name,
  slug,
  city,
  phone,
  tagline,
  slugSanity,
  onNameChange,
  onCityChange,
  onPhoneChange,
  onTaglineChange,
}: ShopDetailsFormFieldsProps) {
  const phoneError =
    phone.length > 0 && phone.length < 10
      ? `Please enter a 10-digit mobile number (${phone.length}/10)`
      : null;

  return (
    <>
      <TextInputField
        id="shop-name"
        type="text"
        label="Shop Name"
        required
        maxLength={120}
        enterKeyHint="next"
        value={name}
        onChange={onNameChange}
        placeholder="e.g. Ramesh Xerox & Stationery"
      />

      <div className="sp-field">
        <label htmlFor="shop-slug" className="sp-field-label">
          <span>Shop Web Slug</span>
          <span aria-hidden="true" className="sp-field-req">
            *
          </span>
          <span className="sp-field-opt">(Public customer URL)</span>
        </label>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
          <span style={{ color: '#64748b', fontSize: '0.875rem', fontWeight: 600 }}>/s/</span>
          <input
            id="shop-slug"
            type="text"
            value={slug}
            readOnly
            aria-readonly="true"
            placeholder="ramesh-xerox"
            required
            className="sp-control"
            style={{ flex: 1, cursor: 'not-allowed' }}
          />
        </div>
        <p className="sp-field-hint">Permanent store identifier (read-only, cannot be changed).</p>
        {slug && !slugSanity?.valid && (
          <p role="alert" className="sp-field-error">
            {slugSanity?.reason}
          </p>
        )}
      </div>

      <TextInputField
        id="shop-city"
        type="text"
        label="City / Town"
        required
        maxLength={100}
        enterKeyHint="next"
        value={city}
        onChange={(e) => onCityChange(e.target.value)}
        placeholder="e.g. Hyderabad"
      />

      <MobileNumberInput
        id="shop-phone"
        label="Contact Phone"
        optional
        value={phone}
        onChange={onPhoneChange}
        error={phoneError}
        enterKeyHint="next"
      />

      <TextInputField
        id="shop-tagline"
        type="text"
        label="Tagline / Notice"
        optional
        maxLength={160}
        enterKeyHint="done"
        value={tagline}
        onChange={(e) => onTaglineChange(e.target.value)}
        placeholder="e.g. Fast colour & B/W printing near Bus Stop"
      />
    </>
  );
}
