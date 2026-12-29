'use client';

import React from 'react';
import { MobileNumberInput, TextInputField } from './form';

export interface ShopProfileFieldsProps {
  studioName?: string;
  contactPhone: string;
  setContactPhone: (val: string) => void;
  address: string;
  setAddress: (val: string) => void;
  disabled?: boolean;
}

export function ShopProfileFields({
  studioName = '',
  contactPhone,
  setContactPhone,
  address,
  setAddress,
  disabled = false,
}: ShopProfileFieldsProps) {
  return (
    <>
      <TextInputField
        id="shop-name-readonly"
        type="text"
        label="Shop Name"
        value={studioName}
        readOnly
        aria-readonly="true"
        hint="Permanent shop name (read-only)."
      />

      <MobileNumberInput
        id="shop-contact-phone-input"
        label="Customer Support Phone"
        optional
        disabled={disabled}
        value={contactPhone}
        onChange={setContactPhone}
        hint="Shown on your customer storefront and order notices."
        enterKeyHint="next"
      />

      <TextInputField
        id="shop-address-input"
        type="text"
        label="Shop Address"
        optional
        maxLength={140}
        placeholder="e.g. Shop #4, Main Road, Hanamkonda"
        value={address}
        disabled={disabled}
        onChange={(e) => setAddress(e.target.value)}
        hint={`Shown on your customer storefront (max 2 lines, ${address.length}/140 characters).`}
        enterKeyHint="done"
      />
    </>
  );
}
