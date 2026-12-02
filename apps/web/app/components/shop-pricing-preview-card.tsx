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
