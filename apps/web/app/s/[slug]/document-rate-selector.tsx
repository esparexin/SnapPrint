'use client';

import React from 'react';
import {
  ColorMode,
  PaperSize,
  PrintSides,
  StudioPrintRatesContract,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import { DocumentRateOptionButton, ModeHeader } from './document-rate-button';
import { DEFAULT_RATES, formatRupees } from './print-rate-card';

interface DocumentRateSelectorProps {
  colorMode: ColorMode;
  sides: PrintSides;
  paperSize: PaperSize;
  printRates?: StudioPrintRatesContract;
  capabilities?: StudioPublicCapabilities;
  isSinglePage: boolean;
  onSelect: (colorMode: ColorMode, sides: PrintSides) => void;
}

export function DocumentRateSelector({
  colorMode,
  sides,
  paperSize,
  printRates,
  capabilities,
  isSinglePage,
  onSelect,
}: DocumentRateSelectorProps) {
  const paperRates = printRates?.[paperSize] || printRates?.A4 || DEFAULT_RATES.A4;
  const bw = paperRates?.black_and_white || DEFAULT_RATES.A4.black_and_white;
  const color = paperRates?.color || DEFAULT_RATES.A4.color;

  const sizeCaps = capabilities?.paperSizeCapabilities?.[paperSize];
  const hasBwRate = Boolean(
    printRates?.[paperSize]
      ? printRates[paperSize].black_and_white
      : printRates?.A4?.black_and_white
  );
  const hasColorRate = Boolean(
    printRates?.[paperSize] ? printRates[paperSize].color : printRates?.A4?.color
  );

  const isBwSupported = sizeCaps
    ? sizeCaps.supportsBw
    : capabilities
      ? capabilities.supportsBlackAndWhite !== false
      : !printRates || hasBwRate;
  const isColorSupported = sizeCaps
    ? sizeCaps.supportsColor
    : Boolean(
        capabilities ? capabilities.supportsColor && (hasColorRate || !printRates) : hasColorRate
      );

  const isDuplexSupported = sizeCaps
    ? sizeCaps.supportsDuplex
    : Boolean(
        capabilities?.supportsDuplex &&
          (capabilities.supportedDuplexSizes?.length === 0 ||
            capabilities.supportedDuplexSizes?.includes(paperSize))
      );

  const canShowDuplex = !isSinglePage && isDuplexSupported;
  const bothModes = isBwSupported && isColorSupported;

  const singleSublabel = (minor: number) => (
    <>
      <span style={{ fontWeight: 600 }}>{formatRupees(minor)}</span>/page
    </>
  );

  const duplexSublabel = (minor: number) => (
    <>
      <span style={{ fontWeight: 600 }}>{formatRupees(minor)}</span>/sheet
    </>
  );

  const renderModeColumn = (
    mode: ColorMode,
    label: string,
    bg: string,
    rates: { singleSidedMinor: number; doubleSidedMinor: number }
  ) => {
    const isSingle = colorMode === mode && (sides === 'single_sided' || isSinglePage);
    const isDouble = colorMode === mode && sides === 'double_sided' && canShowDuplex;
    const isColorMode = mode === 'color';
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: 0 }}>
        <ModeHeader label={label} bg={bg} />
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: bothModes || !canShowDuplex ? '1fr' : '1fr 1fr',
            gap: '6px',
          }}
        >
          <DocumentRateOptionButton
            label="Single-sided"
            sublabel={singleSublabel(rates.singleSidedMinor)}
            isSelected={isSingle}
            isColor={isColorMode}
            onClick={() => onSelect(mode, 'single_sided')}
          />
          {canShowDuplex && (
            <DocumentRateOptionButton
              label="Back-to-Back"
              sublabel={duplexSublabel(rates.doubleSidedMinor)}
              isSelected={isDouble}
              isColor={isColorMode}
              onClick={() => onSelect(mode, 'double_sided')}
            />
          )}
        </div>
      </div>
    );
  };

  return (
    <div style={{ marginBottom: '6px' }}>
      <div className="sf-field-label">Print Type</div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: bothModes ? '1fr 1fr' : '1fr',
          gap: '6px',
        }}
      >
        {isBwSupported && renderModeColumn('black_and_white', 'Black & White', '#1e293b', bw)}
        {isColorSupported &&
          renderModeColumn(
            'color',
            'Colour',
            'linear-gradient(135deg, #ec4899, #8b5cf6, #06b6d4)',
            color
          )}
      </div>
    </div>
  );
}
