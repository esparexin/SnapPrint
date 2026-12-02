'use client';

import React from 'react';

export interface ShopProfileFieldsProps {
  tagline: string;
  setTagline: (val: string) => void;
  contactPhone: string;
  setContactPhone: (val: string) => void;
  address: string;
  setAddress: (val: string) => void;
}

const fieldLabelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '0.8125rem',
  fontWeight: 600,
  color: '#334155',
  marginBottom: '4px',
};

const fieldInputStyle: React.CSSProperties = {
  width: '100%',
  padding: '8px 10px',
  fontSize: '1rem',
  border: '1px solid #cbd5e1',
  borderRadius: '6px',
  boxSizing: 'border-box',
};

export function ShopProfileFields({
  tagline,
  setTagline,
  contactPhone,
  setContactPhone,
  address,
  setAddress,
}: ShopProfileFieldsProps) {
  return (
    <>
      <div>
        <label htmlFor="shop-tagline-input" style={fieldLabelStyle}>
          Shop Tagline
        </label>
        <input
          id="shop-tagline-input"
          type="text"
          placeholder="e.g. Fast A4 Xerox & High-Speed Prints"
          value={tagline}
          onChange={(e) => setTagline(e.target.value)}
          style={fieldInputStyle}
        />
      </div>

      <div>
        <label htmlFor="shop-contact-phone-input" style={fieldLabelStyle}>
          Customer Support Phone
        </label>
        <input
          id="shop-contact-phone-input"
          type="tel"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={10}
          placeholder="e.g. 9876512340"
          value={contactPhone}
          onChange={(e) => setContactPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
          style={fieldInputStyle}
        />
      </div>

      <div>
        <label htmlFor="shop-address-input" style={fieldLabelStyle}>
          Counter Location Address
        </label>
        <input
          id="shop-address-input"
          type="text"
          maxLength={140}
          placeholder="e.g. Shop #4, Main Road, Hanamkonda"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          style={fieldInputStyle}
        />
        <p style={{ margin: '4px 0 0', fontSize: '0.75rem', color: '#64748b' }}>
          Shown on your customer storefront (max 2 lines, {address.length}/140 characters).
        </p>
      </div>
    </>
  );
}
