'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { validateOptionalIndianMobile } from '@snapprint/domain';
import { revealElementInVisualViewport } from '../../../src/viewport-keyboard';
import { MobileNumberInput, TextInputField } from '../../components/form';

interface OrderCustomerFormProps {
  customerName: string;
  customerPhone: string;
  focusPhoneSignal?: number;
  onChangeName: (val: string) => void;
  onChangePhone: (val: string) => void;
}

export function OrderCustomerForm({
  customerName,
  customerPhone,
  focusPhoneSignal = 0,
  onChangeName,
  onChangePhone,
}: OrderCustomerFormProps) {
  const nameId = useId();
  const phoneId = useId();
  const phoneInputRef = useRef<HTMLInputElement>(null);
  const [phoneTouched, setPhoneTouched] = useState(false);

  useEffect(() => {
    if (focusPhoneSignal > 0 && phoneInputRef.current) {
      setPhoneTouched(true);
      phoneInputRef.current.focus();
      revealElementInVisualViewport(phoneInputRef.current);
    }
  }, [focusPhoneSignal]);

  const phoneError =
    customerPhone.length > 0 && customerPhone.length < 10
      ? `Please enter a 10-digit mobile number (${customerPhone.length}/10)`
      : phoneTouched && customerPhone.length === 10
        ? validateOptionalIndianMobile(customerPhone)
        : null;

  return (
    <div className="sf-customer-grid">
      <TextInputField
        id={nameId}
        type="text"
        label="Customer Name"
        optional
        maxLength={100}
        value={customerName}
        onChange={(e) => onChangeName(e.target.value)}
        placeholder="For counter call"
        autoComplete="name"
        enterKeyHint="next"
        inputClassName="sf-customer-input"
      />
      <MobileNumberInput
        inputRef={phoneInputRef}
        id={phoneId}
        label="Mobile Number"
        optional
        value={customerPhone}
        onChange={(digits) => {
          onChangePhone(digits);
          if (phoneTouched && !validateOptionalIndianMobile(digits)) setPhoneTouched(false);
        }}
        onBlur={() => {
          if (customerPhone.length > 0) setPhoneTouched(true);
        }}
        placeholder="10-digit mobile"
        autoComplete="tel-national"
        enterKeyHint="done"
        error={phoneError}
      />
    </div>
  );
}
