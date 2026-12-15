'use client';

import React from 'react';
import { CustomPaperSizeSummary, OrderRecord, PricingTierBreakdown } from '@snapprint/contracts';
import { buildPrintDetailRows, formatCurrencyMinor } from './order-confirmation-styles';
import { PricingTierBreakdownList } from './pricing-tier-breakdown-list';

interface OrderPrintDetailsSectionProps {
  items: OrderRecord['items'];
  totalAmountMinor: number;
  pricingBreakdown?: readonly PricingTierBreakdown[];
  customPaperSizes?: readonly CustomPaperSizeSummary[];
}

export const OrderPrintDetailsSection = React.memo(function OrderPrintDetailsSection({
  items,
  totalAmountMinor,
  pricingBreakdown,
  customPaperSizes,
}: OrderPrintDetailsSectionProps) {
  const hasMultipleItems = items.length > 1;

  return (
    <section className="sf-confirm-section" aria-label="Print Details">
      <h3 className="sf-confirm-section-title">Print Details</h3>
      <div className="sf-confirm-details-list">
        {items.map((item, idx) => (
          <div key={`${item.assetId}-${idx}`} className="sf-confirm-item-group">
            {buildPrintDetailRows(item, customPaperSizes, hasMultipleItems).map((row) => (
              <div key={row.label} className="sf-confirm-kv-row">
                <span className="sf-confirm-kv-label">{row.label}</span>
                <span className="sf-confirm-kv-value" style={row.valueStyle}>
                  {row.value}
                </span>
              </div>
            ))}
          </div>
        ))}
      </div>
      <PricingTierBreakdownList
        pricingBreakdown={pricingBreakdown}
        customPaperSizes={customPaperSizes}
      />
      <div className="sf-confirm-total-row">
        <span>Total Amount</span>
        <span className="sf-confirm-total-amount">{formatCurrencyMinor(totalAmountMinor)}</span>
      </div>
    </section>
  );
});
