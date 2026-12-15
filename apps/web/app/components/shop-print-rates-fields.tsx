'use client';

import React, { useState } from 'react';
import { CustomPaperSize, PaperSize, StudioPrintRatesContract } from '@snapprint/contracts';
import {
  DEFAULT_DOCUMENT_PRINT_RATES,
  PAPER_DIMENSIONS,
  resolveFormatLabel,
} from '@snapprint/domain';
import { getTabBtnStyle } from './operator-portal-styles';
import { ShopPricingPreviewCard } from './shop-pricing-preview-card';
import { ShopRateInputsGrid } from './shop-rate-inputs-grid';

export interface ShopPrintRatesFieldsProps {
  printRates: StudioPrintRatesContract;
  supportedPaperSizes?: PaperSize[];
  activeSize?: PaperSize;
  hideSizeSelector?: boolean;
  customSizes?: CustomPaperSize[];
  supportsColor?: boolean;
  supportsBlackAndWhite?: boolean;
  supportsDuplex?: boolean;
  showFirstPrintPricing?: boolean;
  onChange: (rates: StudioPrintRatesContract) => void;
}

const ALL_SIZES: PaperSize[] = ['A4', 'A3', 'A5', 'A6', 'legal', 'letter', '4x6', '5x7'];
const activeHeaderStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'baseline',
  padding: '6px 0',
  borderBottom: '1px dashed #e2e8f0',
};

export function ShopPrintRatesFields({
  printRates,
  supportedPaperSizes,
  activeSize,
  hideSizeSelector = false,
  customSizes,
  supportsColor = true,
  supportsBlackAndWhite = true,
  supportsDuplex = true,
  showFirstPrintPricing = true,
  onChange,
}: ShopPrintRatesFieldsProps) {
  const configured = Object.keys(printRates).filter((k): k is PaperSize =>
    ALL_SIZES.includes(k as PaperSize)
  );
  const activeSizes = supportedPaperSizes?.length ? supportedPaperSizes : configured;
  const [selectedSize, setSelectedSize] = useState<PaperSize>(activeSizes[0] ?? 'A4');
  const candidate = activeSize ?? selectedSize;
  const currentSize = activeSizes.includes(candidate) ? candidate : (activeSizes[0] ?? 'A4');

  const defaultRates = DEFAULT_DOCUMENT_PRINT_RATES[currentSize] || DEFAULT_DOCUMENT_PRINT_RATES.A4;
  const currentSizeRates = printRates[currentSize] || defaultRates;

  const updateRateField = (
    mode: 'black_and_white' | 'color',
    field:
      | 'singleSidedMinor'
      | 'doubleSidedMinor'
      | 'firstPrintSingleSidedMinor'
      | 'firstPrintDoubleSidedMinor',
    rupees: number | undefined
  ) => {
    const modeRates = { ...(currentSizeRates[mode] || defaultRates[mode]) };
    if (rupees === undefined) delete modeRates[field];
    else modeRates[field] = Math.max(0, Math.round(rupees * 100));
    onChange({ ...printRates, [currentSize]: { ...currentSizeRates, [mode]: modeRates } });
  };

  const dim = PAPER_DIMENSIONS[currentSize];
  const curCustom = customSizes?.find((c) => c.id === currentSize);
  const curDimText = curCustom
    ? `${curCustom.width} × ${curCustom.height} ${curCustom.unit}`
    : dim
      ? `${dim.widthMm} × ${dim.heightMm} mm`
      : undefined;

  return (
    <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '16px', marginTop: '8px' }}>
      <div style={{ marginBottom: '10px' }}>
        <span style={{ fontSize: '0.875rem', fontWeight: 700, color: '#0f172a', display: 'block' }}>
          Paper Sizes &amp; Print Rates
        </span>
        <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
          Configure rates for each supported paper size. Rates apply to live customer quotes.
        </span>
      </div>

      {!hideSizeSelector && (
        <div
          role="tablist"
          aria-label="Supported Paper Sizes"
          style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '10px' }}
        >
          {activeSizes.map((size) => {
            const cust = customSizes?.find((c) => c.id === size);
            const dText = cust
              ? `${cust.width}×${cust.height}${cust.unit}`
              : PAPER_DIMENSIONS[size]
                ? `${PAPER_DIMENSIONS[size].widthMm}×${PAPER_DIMENSIONS[size].heightMm}mm`
                : undefined;
            return (
              <button
                key={size}
                type="button"
                role="tab"
                aria-selected={size === currentSize}
                onClick={() => setSelectedSize(size)}
                style={getTabBtnStyle(size === currentSize)}
              >
                <span>{cust ? cust.name : resolveFormatLabel(size)}</span>
                {dText && <span style={{ fontSize: '10px', color: '#64748b' }}>{dText}</span>}
              </button>
            );
          })}
        </div>
      )}

      <div style={activeHeaderStyle}>
        <span style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a' }}>
          {curCustom ? curCustom.name : resolveFormatLabel(currentSize, customSizes)} Rates
        </span>
        {curDimText && (
          <span style={{ fontSize: '11px', color: '#64748b' }}>Dimensions: {curDimText}</span>
        )}
      </div>

      <ShopRateInputsGrid
        key={currentSize}
        bwRates={currentSizeRates.black_and_white}
        colorRates={currentSizeRates.color}
        supportsColor={supportsColor}
        supportsBw={supportsBlackAndWhite}
        supportsDuplex={supportsDuplex}
        showFirstPrintPricing={showFirstPrintPricing}
        onUpdateBwRate={(side, rs) => updateRateField('black_and_white', side, rs)}
        onUpdateColorRate={(side, rs) => updateRateField('color', side, rs)}
        onUpdateBwFirstPrintRate={(side, rs) => updateRateField('black_and_white', side, rs)}
        onUpdateColorFirstPrintRate={(side, rs) => updateRateField('color', side, rs)}
      />

      <ShopPricingPreviewCard paperSize={currentSize} sizeLabel={curCustom?.name} />
    </div>
  );
}
