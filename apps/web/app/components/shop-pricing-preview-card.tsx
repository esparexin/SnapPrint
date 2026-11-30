'use client';

import React from 'react';
import { PaperSize } from '@snapprint/contracts';
import {
  calculatePrintCostPerCopyMinor,
  SheetPricingRate,
  resolveFormatLabel,
} from '@snapprint/domain';

interface ShopPricingPreviewCardProps {
  paperSize: PaperSize;
  sizeLabel?: string;
  bwRates?: SheetPricingRate;
  colorRates?: SheetPricingRate;
  supportsColor?: boolean;
  supportsBw?: boolean;
  supportsDuplex?: boolean;
}

const formatRs = (minor: number) => {
  const rs = minor / 100;
  return Number.isInteger(rs) ? `₹${rs}` : `₹${rs.toFixed(2)}`;
};

export function ShopPricingPreviewCard({
  paperSize,
  sizeLabel,
  bwRates,
  colorRates,
  supportsColor = true,
  supportsBw = true,
  supportsDuplex = true,
}: ShopPricingPreviewCardProps) {
  const [bwS, bwD] = [bwRates?.singleSidedMinor ?? 0, bwRates?.doubleSidedMinor ?? 0];
  const [colS, colD] = [colorRates?.singleSidedMinor ?? 0, colorRates?.doubleSidedMinor ?? 0];

  const isBwIncomplete = supportsBw && (bwS <= 0 || (supportsDuplex && bwD <= 0));
  const isColorIncomplete = supportsColor && (colS <= 0 || (supportsDuplex && colD <= 0));
  const isIncomplete = isBwIncomplete || isColorIncomplete;

  const renderQuotes = (
    title: string,
    single: number,
    double: number,
    color: string,
    border: string
  ) => (
    <div
      style={{
        backgroundColor: '#fff',
        padding: '8px',
        borderRadius: '6px',
        border: `1px solid ${border}`,
      }}
    >
      <div style={{ fontWeight: 700, color, marginBottom: '4px' }}>{title} Sample Quotes</div>
      <div>
        1 page: <strong>{formatRs(single)}</strong>
      </div>
      {supportsDuplex ? (
        <>
          <div>
            2 pages duplex: <strong>{formatRs(double)}</strong>
          </div>
          <div>
            3 pages duplex:{' '}
            <strong>{formatRs(calculatePrintCostPerCopyMinor(3, true, single, double))}</strong>
          </div>
        </>
      ) : (
        <div>
          2 pages single-sided: <strong>{formatRs(single * 2)}</strong>
        </div>
      )}
    </div>
  );

  return (
    <div
      style={{
        backgroundColor: '#f8fafc',
        border: '1px solid #e2e8f0',
        borderRadius: '8px',
        padding: '12px',
        marginTop: '12px',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '8px',
          flexWrap: 'wrap',
          gap: '6px',
        }}
      >
        <span style={{ fontSize: '12px', fontWeight: 700, color: '#1e293b' }}>
          Customer Quote Preview ({sizeLabel || resolveFormatLabel(paperSize)})
        </span>
        <span
          style={{
            fontSize: '11px',
            padding: '2px 6px',
            borderRadius: '4px',
            fontWeight: 600,
            backgroundColor: isIncomplete ? '#fef2f2' : '#ecfdf5',
            color: isIncomplete ? '#b91c1c' : '#047857',
          }}
        >
          {isIncomplete ? 'Rates Incomplete' : 'Complete'}
        </span>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
          gap: '8px',
          fontSize: '11px',
        }}
      >
        {supportsBw && renderQuotes('B&W', bwS, bwD, '#334155', '#cbd5e1')}
        {supportsColor && renderQuotes('Color', colS, colD, '#86198f', '#f0abfc')}
      </div>

      <div style={{ marginTop: '8px', fontSize: '10px', color: '#64748b', lineHeight: '1.4' }}>
        <strong>Billing Semantics:</strong> Single-sided charged per page; duplex charged per sheet
        (2 pages); odd page at single rate.
      </div>
    </div>
  );
}
