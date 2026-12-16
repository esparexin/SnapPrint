'use client';

import React, { useEffect, useState } from 'react';
import {
  CustomPaperSize,
  PaperSize,
  PaperSizeSchema,
  StudioPrintRatesContract,
} from '@snapprint/contracts';
import {
  DEFAULT_DOCUMENT_PRINT_RATES,
  PrintRateSideField,
  filterSizeEmptyKeys,
  getEmptyRateValidationError,
  nextEmptyRateKeys,
  resolveFormatLabel,
  resolvePaperDimensionText,
  updateStudioRateField,
} from '@snapprint/domain';
import { getTabBtnStyle, rateSectionWrapStyle, rateTabListStyle } from './operator-portal-styles';
import { ShopPricingPreviewCard, ShopPrintRatesHeader } from './shop-pricing-preview-card';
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
  resetKey?: number;
  onRateValidationChange?: (error: string | null) => void;
  onChange: (rates: StudioPrintRatesContract) => void;
}

export function ShopPrintRatesFields(p: ShopPrintRatesFieldsProps) {
  const { printRates, supportedPaperSizes, activeSize, hideSizeSelector = false, customSizes } = p;
  const { supportsColor = true, supportsBlackAndWhite = true, supportsDuplex = true } = p;
  const { showFirstPrintPricing = true, resetKey = 0, onRateValidationChange, onChange } = p;

  const activeSizes = supportedPaperSizes?.length
    ? supportedPaperSizes
    : Object.keys(printRates).filter((k): k is PaperSize => PaperSizeSchema.safeParse(k).success);
  const [selectedSize, setSelectedSize] = useState<PaperSize>(activeSizes[0] ?? 'A4');
  const [emptyKeys, setEmptyKeys] = useState<Set<string>>(() => new Set());
  const curSize = activeSizes.includes(activeSize ?? selectedSize)
    ? (activeSize ?? selectedSize)
    : (activeSizes[0] ?? 'A4');

  useEffect(() => setEmptyKeys(new Set()), [resetKey]);
  const emptyErr = getEmptyRateValidationError(
    emptyKeys,
    activeSizes,
    supportsBlackAndWhite,
    supportsColor,
    supportsDuplex
  );
  useEffect(() => {
    onRateValidationChange?.(emptyErr);
  }, [emptyErr, onRateValidationChange]);

  const currentRates =
    printRates[curSize] || DEFAULT_DOCUMENT_PRINT_RATES[curSize] || DEFAULT_DOCUMENT_PRINT_RATES.A4;
  const updateRateField = (
    mode: 'black_and_white' | 'color',
    field: PrintRateSideField,
    rupees: number | undefined
  ) => {
    if (field === 'singleSidedMinor' || field === 'doubleSidedMinor') {
      setEmptyKeys((prev) =>
        nextEmptyRateKeys(prev, `${curSize}:${mode}:${field}`, rupees === undefined)
      );
      if (rupees === undefined) return;
    }
    onChange(
      updateStudioRateField({
        printRates,
        paperSize: curSize,
        mode,
        field,
        rupees,
        supportsBw: supportsBlackAndWhite,
        supportsColor,
      })
    );
  };

  const curDimText = resolvePaperDimensionText(curSize, customSizes, true);
  const onBw = (s: PrintRateSideField, rs: number | undefined) =>
    updateRateField('black_and_white', s, rs);
  const onColor = (s: PrintRateSideField, rs: number | undefined) =>
    updateRateField('color', s, rs);

  return (
    <div style={rateSectionWrapStyle}>
      {!hideSizeSelector && (
        <div role="tablist" aria-label="Supported Paper Sizes" style={rateTabListStyle}>
          {activeSizes.map((sz) => (
            <button
              key={sz}
              type="button"
              role="tab"
              aria-selected={sz === curSize}
              onClick={() => setSelectedSize(sz)}
              style={getTabBtnStyle(sz === curSize)}
            >
              <span>{resolveFormatLabel(sz, customSizes)}</span>
              {resolvePaperDimensionText(sz, customSizes) && (
                <span style={{ fontSize: '10px', color: '#64748b' }}>
                  {resolvePaperDimensionText(sz, customSizes)}
                </span>
              )}
            </button>
          ))}
        </div>
      )}
      <ShopPrintRatesHeader label={resolveFormatLabel(curSize, customSizes)} dimText={curDimText} />
      <ShopRateInputsGrid
        key={`${curSize}-${resetKey}`}
        bwRates={currentRates.black_and_white}
        colorRates={currentRates.color}
        supportsColor={supportsColor}
        supportsBw={supportsBlackAndWhite}
        supportsDuplex={supportsDuplex}
        showFirstPrintPricing={showFirstPrintPricing}
        emptyFieldKeys={filterSizeEmptyKeys(emptyKeys, curSize)}
        onUpdateBwRate={onBw}
        onUpdateColorRate={onColor}
        onUpdateBwFirstPrintRate={onBw}
        onUpdateColorFirstPrintRate={onColor}
      />
      <ShopPricingPreviewCard
        paperSize={curSize}
        sizeLabel={customSizes?.find((c) => c.id === curSize)?.name}
      />
    </div>
  );
}
