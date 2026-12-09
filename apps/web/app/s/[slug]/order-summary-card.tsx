'use client';

import React from 'react';
import {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  OrderRecord,
  PublicPaymentSettings,
} from '@snapprint/contracts';
import { resolveCustomerPaymentMethods } from '@snapprint/domain';
import { OrderCustomerForm } from './order-customer-form';
import { OrderItemsBreakdown } from './order-items-breakdown';
import { OrderPrintLimitNotice } from './order-print-limit-notice';
import { useOrderPrintLimit } from './use-order-print-limit';
import { OrderStickyCtaBar } from './order-sticky-cta-bar';
import { orderSummaryStyles as s, fallbackPaymentSettings } from './order-summary-styles';
import { useOrderSummary } from './use-order-summary';

interface OrderSummaryCardProps {
  slug: string;
  sessionId: string;
  token: string;
  configs: DocumentPrintConfig[];
  onOrderSubmitted: (order: OrderRecord, method?: 'cash' | 'online') => void;
  isAcceptingOrders?: boolean;
  customPaperSizes?: readonly CustomPaperSizeSummary[];
  capabilities?: StudioPublicCapabilities;
  contactPhone?: string;
  payment?: PublicPaymentSettings;
  pageCounts?: Record<string, number>;
  smartPaperLayout?: SmartPaperLayout;
}

  if (configs.length === 0) return null;
  return (
    <div className="sf-order-card">
      <div style={s.header}>
        <h3 style={s.title}>Print Order</h3>
        {summary.loadingQuote && <span style={s.recalculating}>Recalculating...</span>}
      </div>
      {summary.error && (
        <div role="alert" style={s.errorBox}>
          {summary.error}
        </div>
      )}
      {summary.quote && (
        <div>
          <OrderItemsBreakdown items={summary.quote.items} customPaperSizes={customPaperSizes} />
          <div style={s.totalRow}>
            <div>
              <span style={s.totalLabel}>Total Bill</span>
              <div style={s.totalSheets}>
                {summary.quote.totalSheets} total printed{' '}
                {summary.quote.totalSheets === 1 ? 'sheet' : 'sheets'}
              </div>
            </div>
            <div style={s.totalAmount}>₹{(summary.quote.totalAmountMinor / 100).toFixed(2)}</div>
          </div>
        </div>
      )}
      <OrderStickyCtaBar
        quote={summary.quote}
        loadingQuote={summary.loadingQuote}
        submitting={summary.submitting}
        isAcceptingOrders={isAcceptingOrders}
        limitBlocked={printLimit.isOverLimit}
        limitMessage={printLimit.limitMessage}
        enableCounter={enableCounter}
        enableOnline={enableOnline}
        sliderResetKey={summary.sliderResetKey}
        onSubmit={summary.submitOrder}
      />
    </div>
  );
}
