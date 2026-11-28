'use client';

import React from 'react';
import { QuoteResponse } from '@snapprint/contracts';
import { SlideToPay } from '../../../components/ui/slide-to-pay';
import { AlertIcon } from './storefront-icons';

interface OrderStickyCtaBarProps {
  quote: QuoteResponse | null;
  loadingQuote: boolean;
  submitting: boolean;
  isAcceptingOrders: boolean;
  enableOnline?: boolean;
  onSubmit: (method: 'cash' | 'online') => void;
}

export function OrderStickyCtaBar({
  quote,
  loadingQuote,
  submitting,
  isAcceptingOrders,
  enableOnline = true,
  onSubmit,
}: OrderStickyCtaBarProps) {
  const disabled = submitting || !quote || loadingQuote || isAcceptingOrders === false;
  const amountFormatted = quote ? `₹${(quote.totalAmountMinor / 100).toFixed(2)}` : '₹0.00';

  return (
    <div className="sf-sticky-bar">
      <div className="sf-sticky-inner">
        <div style={{ minWidth: 0, flexShrink: 0 }}>
          {quote ? (
            <div>
              <div style={{ fontSize: '15px', fontWeight: 800, color: '#0284c7', lineHeight: 1.2 }}>
                {amountFormatted}
              </div>
              <div style={{ fontSize: '11px', color: '#64748b', whiteSpace: 'nowrap' }}>
                {quote.totalSheets} total sheet{quote.totalSheets === 1 ? '' : 's'}
              </div>
            </div>
          ) : (
            <span style={{ fontSize: '12px', color: '#64748b', fontWeight: 500 }}>
              {loadingQuote ? 'Calculating...' : 'Ready to print'}
            </span>
          )}
        </div>

        <div style={{ flex: 1, maxWidth: '380px', minWidth: 0 }}>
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
            <SlideToPay
              amountFormatted={amountFormatted}
              enableOnline={enableOnline}
              onSelectCash={() => onSubmit('cash')}
              onSelectOnline={() => onSubmit('online')}
              loading={submitting}
              disabled={disabled}
            />
          )}
        </div>
      </div>
    </div>
  );
}
