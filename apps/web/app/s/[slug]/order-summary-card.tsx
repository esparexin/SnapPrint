'use client';

import React from 'react';
import {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  OrderRecord,
  PublicPaymentSettings,
  SmartPaperLayout,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import {
  DEFAULT_PAYMENT_SETTINGS,
  formatCurrencyMinor,
  resolveCustomerPaymentMethods,
} from '@snapprint/domain';
import { FormAlert } from '../../components/form';
import { OrderCustomerForm } from './order-customer-form';
import { OrderItemsBreakdown } from './order-items-breakdown';
import { OrderPrintLimitNotice } from './order-print-limit-notice';
import { PricingTierBreakdownList } from './pricing-tier-breakdown-list';
import { useOrderPrintLimit } from './use-order-print-limit';
import { OrderStickyCtaBar } from './order-sticky-cta-bar';
import { orderSummaryStyles as s } from './order-summary-styles';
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

export function OrderSummaryCard({
  slug,
  sessionId,
  token,
  configs,
  onOrderSubmitted,
  isAcceptingOrders = true,
  customPaperSizes,
  capabilities,
  contactPhone,
  payment,
  pageCounts = {},
  smartPaperLayout,
}: OrderSummaryCardProps) {
  const summary = useOrderSummary({
    slug,
    sessionId,
    token,
    configs,
    pageCounts,
    smartPaperLayout,
    onOrderSubmitted,
  });
  const printLimit = useOrderPrintLimit(
    configs,
    pageCounts,
    summary.quote?.totalSheets,
    capabilities,
    smartPaperLayout
  );
  const methods = resolveCustomerPaymentMethods(payment ?? DEFAULT_PAYMENT_SETTINGS);
  const enableCounter = methods.includes('counter_cash');
  const enableOnline = methods.includes('razorpay');

  if (configs.length === 0) return null;
  return (
    <div className="sf-order-card">
      <div style={s.header}>
        <h3 style={s.title}>Print Order</h3>
        {summary.loadingQuote && <span style={s.recalculating}>Recalculating...</span>}
      </div>
      {summary.error && <FormAlert style={{ marginBottom: '10px' }}>{summary.error}</FormAlert>}
      {summary.quote && (
        <div>
          <OrderItemsBreakdown items={summary.quote.items} customPaperSizes={customPaperSizes} />
          <PricingTierBreakdownList
            pricingBreakdown={summary.quote.pricingBreakdown}
            customPaperSizes={customPaperSizes}
          />
          <div style={s.totalRow}>
            <div>
              <span style={s.totalLabel}>Total Bill</span>
              <div style={s.totalSheets}>
                {summary.quote.totalSheets} total printed{' '}
                {summary.quote.totalSheets === 1 ? 'sheet' : 'sheets'}
              </div>
            </div>
            <div style={s.totalAmount}>{formatCurrencyMinor(summary.quote.totalAmountMinor)}</div>
          </div>
        </div>
      )}
      <div>
        <OrderCustomerForm
          customerName={summary.customerName}
          customerPhone={summary.customerPhone}
          focusPhoneSignal={summary.focusPhoneSignal}
          phoneError={summary.phoneError}
          onChangeName={summary.setCustomerName}
          onChangePhone={summary.setCustomerPhone}
        />
        {printLimit.showNotice && printLimit.limit !== undefined && (
          <OrderPrintLimitNotice
            limit={printLimit.limit}
            contactPhone={contactPhone}
            onContinue={printLimit.dismissNotice}
          />
        )}
      </div>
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
        onSubmit={(method) => summary.submitOrder(method, printLimit)}
      />
    </div>
  );
}
