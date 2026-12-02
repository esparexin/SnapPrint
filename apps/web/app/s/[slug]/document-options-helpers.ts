import React from 'react';
import {
  PaperSize,
  PaperSizeSchema,
  StudioPrintRatesContract,
  StudioPublicCapabilities,
} from '@snapprint/contracts';

export const parseSizes = (s: string[]) =>
  s.filter((k) => PaperSizeSchema.safeParse(k).success) as PaperSize[];

export function resolveSizeModeSupport(
  paperSize: PaperSize | undefined,
  capabilities?: StudioPublicCapabilities,
  printRates?: StudioPrintRatesContract
): { isBwSupported: boolean; isColorSupported: boolean } {
  const sizeCaps = paperSize ? capabilities?.paperSizeCapabilities?.[paperSize] : undefined;
  const hasBwRate = Boolean(
    paperSize && printRates?.[paperSize]
      ? printRates[paperSize].black_and_white
      : printRates?.A4?.black_and_white
  );
  const hasColorRate = Boolean(
    paperSize && printRates?.[paperSize] ? printRates[paperSize].color : printRates?.A4?.color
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
  return { isBwSupported, isColorSupported };
}

export const GRID_STYLE: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
  gap: '6px',
  marginBottom: '6px',
};

export const SELECT_STYLE: React.CSSProperties = {
  width: '100%',
  padding: '6px 10px',
  borderRadius: '6px',
  border: '1px solid #cbd5e1',
  backgroundColor: '#ffffff',
  fontSize: '13px',
  color: '#1e293b',
  cursor: 'pointer',
  height: '34px',
};
