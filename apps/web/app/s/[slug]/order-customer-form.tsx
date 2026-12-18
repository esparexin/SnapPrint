'use client';

import React, { useEffect, useId, useRef } from 'react';
import { revealElementInVisualViewport } from '../../../src/viewport-keyboard';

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

  useEffect(() => {
    if (focusPhoneSignal > 0 && phoneInputRef.current) {
      phoneInputRef.current.focus();
      revealElementInVisualViewport(phoneInputRef.current);
    }
  }, [focusPhoneSignal]);

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onChangePhone(e.target.value.replace(/\D/g, '').slice(0, 10));
  };

  const isPhoneIncomplete = customerPhone.length > 0 && customerPhone.length < 10;

  return (
    <div className="sf-customer-grid">
      <div style={{ minWidth: 0 }}>
        <label htmlFor={nameId} className="sf-field-label">
          Customer Name (Optional)
        </label>
        <input
          id={nameId}
          type="text"
          value={customerName}
          onChange={(e) => onChangeName(e.target.value)}
          placeholder="For counter call"
          autoComplete="name"
          enterKeyHint="next"
          className="sf-customer-input"
        />
      </div>
      <div style={{ minWidth: 0 }}>
        <label htmlFor={phoneId} className="sf-field-label">
          Mobile Number (Optional)
        </label>
        <input
          ref={phoneInputRef}
          id={phoneId}
          type="tel"
          value={customerPhone}
          onChange={handlePhoneChange}
          placeholder="10-digit mobile"
          autoComplete="tel"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={10}
          enterKeyHint="done"
          className="sf-customer-input"
          style={isPhoneIncomplete ? { borderColor: '#ef4444' } : undefined}
          aria-invalid={isPhoneIncomplete}
          aria-describedby={isPhoneIncomplete ? `${phoneId}-error` : undefined}
        />
        {isPhoneIncomplete && (
          <div id={`${phoneId}-error`} role="alert" className="sf-inline-error">
            Please enter a 10-digit mobile number ({customerPhone.length}/10)
          </div>
        )}
      </div>
    </div>
  );
}
