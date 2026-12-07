import React from 'react';
import {
  DocumentPrintConfig,
  PaperSize,
  PaperSizeSchema,
  StudioPrintRatesContract,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import { reconcileDocumentOptionModes } from '@snapprint/domain';

export const parseSizes = (s: string[]) =>
  s.filter((k) => PaperSizeSchema.safeParse(k).success) as PaperSize[];

export const reconcileOptionModes = reconcileDocumentOptionModes;

export function reconcileConfigWithScaling(
  config: DocumentPrintConfig,
  effectivePaperSize: PaperSize | undefined,
  isSinglePage: boolean,
  hasReliablePhysicalSize: boolean,
  capabilities?: StudioPublicCapabilities,
  printRates?: StudioPrintRatesContract
): DocumentPrintConfig | null {
  const patched = reconcileDocumentOptionModes(
    config,
    effectivePaperSize,
    isSinglePage,
    capabilities,
    printRates
  );
  const base = patched ?? config;
  const resetScaling =
    (!capabilities?.supportsAdvancedScaling || !hasReliablePhysicalSize) &&
    base.scaling !== 'fit_to_page';
  if (!patched && !resetScaling) return null;
  return resetScaling ? { ...base, scaling: 'fit_to_page' } : base;
}

export function applyPaperSizeSelection(
  config: DocumentPrintConfig,
  size: PaperSize,
  isSinglePage: boolean,
  capabilities?: StudioPublicCapabilities,
  printRates?: StudioPrintRatesContract
): DocumentPrintConfig {
  const next = { ...config, paperSize: size };
  return reconcileOptionModes(next, size, isSinglePage, capabilities, printRates) ?? next;
}

export function resolveAvailablePaperSizes(
  capabilities?: StudioPublicCapabilities,
  printRates?: StudioPrintRatesContract
): PaperSize[] {
  const caps = parseSizes(capabilities?.supportedPaperSizes ?? []);
  return caps.length > 0 ? caps : parseSizes(Object.keys(printRates || {}));
}

export function getCustomPaperNameMap(
  capabilities?: StudioPublicCapabilities
): Map<string, string> {
  return new Map(capabilities?.customPaperSizes?.map((c) => [c.id, c.name]));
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
