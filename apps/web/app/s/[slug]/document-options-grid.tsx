'use client';

import React from 'react';
import {
  ColorMode,
  DocumentPrintConfig,
  PrintSides,
  StudioPrintRatesContract,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import {
  GRID_STYLE,
  applyGridReconciliation,
  applyPaperSizeSelection,
  getCustomPaperNameMap,
  resolveAvailablePaperSizes,
  resolveOptionsGridContext,
} from './document-options-helpers';

import { DocumentRateSelector } from './document-rate-selector';
import { DocumentOrientationSelect } from './document-orientation-select';
import { DocumentPagesPerSheetSelect } from './document-pages-per-sheet-select';
import { MorePrintOptionsSection, PaperSizeOptionGroup } from './document-scaling-select';
interface DocumentOptionsGridProps {
  config: DocumentPrintConfig;
  pageCount?: number;
  allowPagesPerSheet?: boolean;
  hasReliablePhysicalSize?: boolean;
  printRates?: StudioPrintRatesContract;
  capabilities?: StudioPublicCapabilities;
  smartPaperActive?: boolean;
  adaptiveMode?: boolean;
  onUpdate: (updated: DocumentPrintConfig) => void;
}

export function DocumentOptionsGrid(p: DocumentOptionsGridProps) {
  const { config, pageCount, allowPagesPerSheet = false, hasReliablePhysicalSize = true } = p;
  const { printRates, capabilities, smartPaperActive = false, adaptiveMode = false, onUpdate } = p;
  const { isSinglePage, effectiveSelectedPages, perSheet, isSinglePrintedFace } =
    resolveOptionsGridContext(config, pageCount, smartPaperActive);
  const availableSizes = resolveAvailablePaperSizes(capabilities, printRates);
  const customMap = getCustomPaperNameMap(capabilities);
  const effectivePaperSize = availableSizes.includes(config.paperSize)
    ? config.paperSize
    : availableSizes[0];

  React.useEffect(() => {
    applyGridReconciliation({
      ...p,
      effectivePaperSize,
      isSinglePage,
      hasReliablePhysicalSize,
      smartPaperActive,
    });
  }, [
    smartPaperActive,
    effectivePaperSize,
    isSinglePage,
    hasReliablePhysicalSize,
    capabilities,
    printRates,
    pageCount,
    config,
  ]);
  if (availableSizes.length === 0)
    return (
      <div className="sf-field-label" style={{ color: '#94a3b8', padding: '8px 0' }}>
        No print sizes configured. Contact the shop for assistance.
      </div>
    );
  const handleRateSelect = (colorMode: ColorMode, sides: PrintSides) =>
    effectivePaperSize &&
    onUpdate({
      ...config,
      paperSize: effectivePaperSize,
      colorMode,
      sides: isSinglePrintedFace ? 'single_sided' : sides,
    });
  const showPaperSize = !adaptiveMode || availableSizes.length > 1;
  const showPagesPerSheet =
    allowPagesPerSheet && !smartPaperActive && (pageCount ?? 1) > 1 && effectiveSelectedPages >= 2;
  const showScaling =
    capabilities?.supportsAdvancedScaling === true && (!adaptiveMode || !smartPaperActive);
  return (
    <div>
      <DocumentRateSelector
        colorMode={config.colorMode}
        sides={config.sides}
        paperSize={effectivePaperSize!}
        printRates={printRates}
        capabilities={capabilities}
        isSinglePage={isSinglePrintedFace}
        onSelect={handleRateSelect}
      />
      <div style={GRID_STYLE}>
        {showPaperSize && (
          <PaperSizeOptionGroup
            availableSizes={availableSizes}
            selectedSize={effectivePaperSize!}
            customMap={customMap}
            onSelect={(size) =>
              onUpdate(
                applyPaperSizeSelection(
                  config,
                  size,
                  isSinglePage,
                  capabilities,
                  printRates,
                  pageCount
                )
              )
            }
          />
        )}
        {!smartPaperActive && (
          <DocumentOrientationSelect
            value={config.orientation}
            onChange={(orientation) => onUpdate({ ...config, orientation })}
          />
        )}
        {showPagesPerSheet && (
          <DocumentPagesPerSheetSelect
            value={perSheet}
            onChange={(nextPerSheet) =>
              onUpdate({
                ...config,
                pagesPerSheet: nextPerSheet,
                ...(nextPerSheet > 1 && config.scaling === 'actual_size'
                  ? { scaling: 'fit_to_page' as const }
                  : {}),
              })
            }
          />
        )}
        {showScaling && (
          <MorePrintOptionsSection
            scaling={config.scaling}
            allowExactScaling={hasReliablePhysicalSize && perSheet === 1}
            adaptiveMode={adaptiveMode}
            onChange={(scaling) => onUpdate({ ...config, scaling })}
          />
        )}
      </div>
    </div>
  );
}
