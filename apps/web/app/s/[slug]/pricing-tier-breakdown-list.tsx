'use client';

import React from 'react';
import { CustomPaperSizeSummary, PricingTierBreakdown } from '@snapprint/contracts';
import { resolveFormatLabel } from './format-size-label';
import { formatRupees } from './print-rate-card';

interface PricingTierBreakdownListProps {
  pricingBreakdown?: readonly PricingTierBreakdown[];
  customPaperSizes?: readonly CustomPaperSizeSummary[];
}

function formatTierHeader(
  tier: PricingTierBreakdown,
  customPaperSizes?: readonly CustomPaperSizeSummary[]
): string {
  const size = resolveFormatLabel(tier.paperSize, customPaperSizes, tier.paperSizeLabel);
  const color = tier.colorMode === 'color' ? 'Color' : 'B&W';
  const sides = tier.sides === 'double_sided' ? 'Duplex' : 'Single-sided';
  return `${size} · ${color} · ${sides}`;
}

export function PricingTierBreakdownList({
  pricingBreakdown,
  customPaperSizes,
}: PricingTierBreakdownListProps) {
  if (!pricingBreakdown || pricingBreakdown.length === 0) return null;
  const isSingleTier = pricingBreakdown.length === 1;

  return (
    <div
      style={{
        display: 'grid',
        gap: '6px',
        padding: '8px 10px',
        marginBottom: '8px',
        backgroundColor: '#f8fafc',
        border: '1px solid #e2e8f0',
        borderRadius: '6px',
        fontSize: '12px',
        color: '#334155',
      }}
      aria-label="Pricing Breakdown"
    >
      {pricingBreakdown.map((tier, idx) => (
        <div
          key={`${tier.paperSize}-${tier.colorMode}-${tier.sides}-${tier.regularUnitMinor}-${tier.firstPrintUnitMinor}-${idx}`}
          style={{
            display: 'grid',
            gap: '2px',
            ...(idx > 0 ? { borderTop: '1px dashed #cbd5e1', paddingTop: '6px' } : {}),
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
            <span>
              {isSingleTier
                ? `Total prints: ${tier.totalUnits}`
                : `${formatTierHeader(tier, customPaperSizes)} (${tier.totalUnits} ${tier.totalUnits === 1 ? 'print' : 'prints'})`}
            </span>
            {!isSingleTier && <span>{formatRupees(tier.tierSubtotalMinor)}</span>}
          </div>

          {tier.hasFirstPrintPricing ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: '#475569' }}>
                <span>First print</span>
                <span>{formatRupees(tier.firstPrintUnitMinor)}</span>
              </div>
              {tier.additionalUnits > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#475569' }}>
                  <span>
                    Additional prints ({tier.additionalUnits} ×{' '}
                    {formatRupees(tier.regularUnitMinor)})
                  </span>
                  <span>{formatRupees(tier.additionalSubtotalMinor)}</span>
                </div>
              )}
            </>
          ) : (
            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#475569' }}>
              <span>
                Regular prints ({tier.totalUnits} × {formatRupees(tier.regularUnitMinor)})
              </span>
              <span>{formatRupees(tier.tierSubtotalMinor)}</span>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
