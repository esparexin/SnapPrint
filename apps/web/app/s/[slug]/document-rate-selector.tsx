'use client';

import React from 'react';
import {
  ColorMode,
  PaperSize,
  PrintSides,
  SheetPricingRateContract,
  StudioPrintRatesContract,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import { resolvePaperSizeCapabilityFlags } from '@snapprint/domain';
import { DocumentRateOptionButton, ModeHeader, RatePriceSublabel } from './document-rate-button';
import { DEFAULT_RATES } from './print-rate-card';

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
  const bw: SheetPricingRateContract =
    paperRates?.black_and_white || DEFAULT_RATES.A4.black_and_white;
  const color: SheetPricingRateContract = paperRates?.color || DEFAULT_RATES.A4.color;

  const { isBwSupported, isColorSupported, isBwDuplexSupported, isColorDuplexSupported } =
    resolvePaperSizeCapabilityFlags(paperSize, capabilities, printRates);
  const bothModes = isBwSupported && isColorSupported;

  const isFirstActive = (reg: number, first?: number) => first !== undefined && first > reg;
  const hasFirstPrintOnSize = Boolean(
    (isBwSupported &&
      (isFirstActive(bw.singleSidedMinor, bw.firstPrintSingleSidedMinor) ||
        (!isSinglePage &&
          isBwDuplexSupported &&
          isFirstActive(bw.doubleSidedMinor, bw.firstPrintDoubleSidedMinor)))) ||
      (isColorSupported &&
        (isFirstActive(color.singleSidedMinor, color.firstPrintSingleSidedMinor) ||
          (!isSinglePage &&
            isColorDuplexSupported &&
            isFirstActive(color.doubleSidedMinor, color.firstPrintDoubleSidedMinor))))
  );

  const renderModeColumn = (
    mode: ColorMode,
    label: string,
    bg: string,
    rates: {
      singleSidedMinor: number;
      doubleSidedMinor: number;
      firstPrintSingleSidedMinor?: number;
      firstPrintDoubleSidedMinor?: number;
    }
  ) => {
    const isColorMode = mode === 'color';
    const modeDuplexSupported =
      !isSinglePage && (isColorMode ? isColorDuplexSupported : isBwDuplexSupported);
    const isSingle = colorMode === mode && (sides === 'single_sided' || !modeDuplexSupported);
    const isDouble = colorMode === mode && sides === 'double_sided' && modeDuplexSupported;
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: 0 }}>
        <ModeHeader label={label} bg={bg} />
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: bothModes || !modeDuplexSupported ? '1fr' : '1fr 1fr',
            gap: '6px',
          }}
        >
          <DocumentRateOptionButton
            label="Single-sided"
            sublabel={
              <RatePriceSublabel
                regularMinor={rates.singleSidedMinor}
                firstPrintMinor={rates.firstPrintSingleSidedMinor}
                unit="page"
              />
            }
            isSelected={isSingle}
            isColor={isColorMode}
            onClick={() => onSelect(mode, 'single_sided')}
          />
          {modeDuplexSupported && (
            <DocumentRateOptionButton
              label="Back-to-Back"
              sublabel={
                <RatePriceSublabel
                  regularMinor={rates.doubleSidedMinor}
                  firstPrintMinor={rates.firstPrintDoubleSidedMinor}
                  unit="sheet"
                />
              }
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
      {hasFirstPrintOnSize && (
        <div style={{ fontSize: '11px', color: '#64748b', marginTop: '5px' }}>
          First print pricing applies once for each applicable print rate in your order.
        </div>
      )}
    </div>
  );
}
