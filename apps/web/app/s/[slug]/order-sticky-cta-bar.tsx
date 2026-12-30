'use client';

import React, { useCallback } from 'react';
import { QuoteResponse } from '@snapprint/contracts';
import { formatCurrencyMinor } from '@snapprint/domain';
import { SlideToPay } from '../../../components/ui/slide-to-pay';
import { AlertIcon } from './storefront-icons';

interface OrderStickyCtaBarProps {
  quote: QuoteResponse | null;
  loadingQuote: boolean;
  submitting: boolean;
  isAcceptingOrders: boolean;
  limitBlocked?: boolean;
  limitMessage?: string;
  enableCounter?: boolean;
  enableOnline?: boolean;
  sliderResetKey?: number;
  onSubmit: (method: 'cash' | 'online') => void;
}

export function OrderStickyCtaBar({
  quote,
  loadingQuote,
  submitting,
  isAcceptingOrders,
  limitBlocked = false,
  limitMessage,
  enableCounter = true,
  enableOnline = true,
  sliderResetKey = 0,
  onSubmit,
}: OrderStickyCtaBarProps) {
  const disabled =
    submitting || !quote || loadingQuote || isAcceptingOrders === false || limitBlocked;
  const amountFormatted = formatCurrencyMinor(quote ? quote.totalAmountMinor : 0);

  const handleCash = useCallback(() => onSubmit('cash'), [onSubmit]);
  const handleOnline = useCallback(() => onSubmit('online'), [onSubmit]);

  return (
    <div className="sf-sticky-bar">
      <div className="sf-sticky-inner">
        {isAcceptingOrders === false ? (
          <button
            type="button"
            disabled
            className="sf-sticky-btn"
            style={{ width: '100%', backgroundColor: '#94a3b8' }}
          >
            <AlertIcon size={15} /> Printer Offline
          </button>
        ) : (
          <>
            {limitBlocked && limitMessage && (
              <div
                style={{
                  fontSize: '12px',
                  color: '#92400e',
                  textAlign: 'center',
                  marginBottom: '6px',
                }}
              >
                {limitMessage}
              </div>
            )}
            <SlideToPay
              amountFormatted={amountFormatted}
              enableCounter={enableCounter}
              enableOnline={enableOnline}
              onSelectCash={handleCash}
              onSelectOnline={handleOnline}
              loading={submitting}
              disabled={disabled}
              resetKey={sliderResetKey}
            />
          </>
        )}
      </div>
    </div>
  );
}
