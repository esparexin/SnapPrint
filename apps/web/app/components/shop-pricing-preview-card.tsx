'use client';

import React from 'react';
import { PaperSize } from '@snapprint/contracts';
import { resolveFormatLabel } from '@snapprint/domain';

interface ShopPricingPreviewCardProps {
  paperSize: PaperSize;
  sizeLabel?: string;
}

export function ShopPricingPreviewCard({ paperSize, sizeLabel }: ShopPricingPreviewCardProps) {
  return (
    <div style={{ marginTop: '8px', fontSize: '0.75rem', color: '#64748b' }}>
      Customer Quote Preview ({sizeLabel || resolveFormatLabel(paperSize)})
    </div>
  );
}

export function ShopPrintRatesHeader({ label, dimText }: { label: string; dimText?: string }) {
  return (
    <>
      <div style={{ marginBottom: '10px' }}>
        <span style={{ fontSize: '0.875rem', fontWeight: 700, color: '#0f172a', display: 'block' }}>
          Paper Sizes &amp; Print Rates
        </span>
        <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
          Configure rates for each supported paper size. Rates apply to live customer quotes.
        </span>
      </div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          padding: '6px 0',
          borderBottom: '1px dashed #e2e8f0',
        }}
      >
        <span style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a' }}>{label} Rates</span>
        {dimText && (
          <span style={{ fontSize: '11px', color: '#64748b' }}>Dimensions: {dimText}</span>
        )}
      </div>
    </>
  );
}
