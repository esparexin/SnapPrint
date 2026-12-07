'use client';

import React, { useState } from 'react';
import {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  OrderRecord,
  PublicPaymentSettings,
} from '@snapprint/contracts';
import { resolveCustomerPaymentMethods } from '@snapprint/domain';
import { OrderCustomerForm } from './order-customer-form';
import { OrderItemsBreakdown } from './order-items-breakdown';
import { OrderStickyCtaBar } from './order-sticky-cta-bar';
import { SmartPaperAdjustmentEditor } from './smart-paper-adjustment-editor';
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
  payment?: PublicPaymentSettings;
  pageCounts?: Record<string, number>;
}

export function OrderSummaryCard({
  slug,
  sessionId,
  token,
  configs,
  onOrderSubmitted,
  isAcceptingOrders = true,
  customPaperSizes,
  payment,
  pageCounts = {},
}: OrderSummaryCardProps) {
  const [editorOpen, setEditorOpen] = useState(false);
  const summary = useOrderSummary({
    slug,
    sessionId,
    token,
    configs,
    pageCounts,
    onOrderSubmitted,
  });
  const enableOnline = resolveCustomerPaymentMethods(payment ?? fallbackPaymentSettings).includes(
    'razorpay'
  );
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
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
        <button type="button" onClick={() => setEditorOpen(true)} style={{ minHeight: 44 }}>
          {summary.smartPaperLayout ? 'Edit paper layout' : 'Preview & adjust paper layout'}
        </button>
        {summary.smartPaperLayout && (
          <button type="button" onClick={summary.clearSmartPaperLayout} style={{ minHeight: 44 }}>
            Remove layout
          </button>
        )}
      </div>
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
      <OrderCustomerForm
        customerName={summary.customerName}
        customerPhone={summary.customerPhone}
        focusPhoneSignal={summary.focusPhoneSignal}
        onChangeName={summary.setCustomerName}
        onChangePhone={summary.setCustomerPhone}
      />
      <OrderStickyCtaBar
        quote={summary.quote}
        loadingQuote={summary.loadingQuote}
        submitting={summary.submitting}
        isAcceptingOrders={isAcceptingOrders}
        enableOnline={enableOnline}
        sliderResetKey={summary.sliderResetKey}
        onSubmit={summary.submitOrder}
      />
      {editorOpen && (
        <SmartPaperAdjustmentEditor
          configs={configs}
          pageCounts={pageCounts}
          customPaperSizes={customPaperSizes}
          onApply={(layout) => {
            summary.applySmartPaperLayout(layout);
            setEditorOpen(false);
          }}
          onClose={() => setEditorOpen(false)}
        />
      )}
    </div>
  );
}
