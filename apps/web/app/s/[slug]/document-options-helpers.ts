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
  gridTemplateColumns: 'minmax(0, 1fr)',
  gap: '12px',
  marginBottom: '12px',
};

export function resolveRadioGroupKeyIndex(
  key: string,
  currentIndex: number,
  disabledFlags: readonly boolean[]
): number {
  const len = disabledFlags.length;
  const step =
    key === 'ArrowRight' || key === 'ArrowDown'
      ? 1
      : key === 'ArrowLeft' || key === 'ArrowUp'
        ? -1
        : 0;
  if (step !== 0) {
    for (let offset = 1; offset <= len; offset++) {
      const idx = (currentIndex + offset * step + len) % len;
      if (!disabledFlags[idx]) return idx;
    }
    return -1;
  }
  if (key === 'Home') return disabledFlags.findIndex((d) => !d);
  if (key === 'End') {
    for (let i = len - 1; i >= 0; i--) {
      if (!disabledFlags[i]) return i;
    }
  }
  return -1;
}
