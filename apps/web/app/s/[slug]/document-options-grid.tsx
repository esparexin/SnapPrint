'use client';

import React, { useMemo } from 'react';
import {
  ColorMode,
  DocumentPrintConfig,
  PrintSides,
  StudioPrintRatesContract,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import { DocumentRateSelector } from './document-rate-selector';
import { DocumentOrientationSelect } from './document-orientation-select';
import { MorePrintOptionsSection, PaperSizeOptionGroup } from './document-scaling-select';
import {
  GRID_STYLE,
  applyPaperSizeSelection,
  getCustomPaperNameMap,
  reconcileConfigWithScaling,
  resolveAvailablePaperSizes,
} from './document-options-helpers';

interface DocumentOptionsGridProps {
  config: DocumentPrintConfig;
  pageCount?: number;
  hasReliablePhysicalSize?: boolean;
  printRates?: StudioPrintRatesContract;
  capabilities?: StudioPublicCapabilities;
  smartPaperActive?: boolean;
  adaptiveMode?: boolean;
  onUpdate: (updated: DocumentPrintConfig) => void;
}

export function DocumentOptionsGrid({
  config,
  pageCount,
  hasReliablePhysicalSize = true,
  printRates,
  capabilities,
  smartPaperActive = false,
  adaptiveMode = false,
  onUpdate,
}: DocumentOptionsGridProps) {
  const isSinglePage = pageCount === 1 && !smartPaperActive;
  const availableSizes = useMemo(
    () => resolveAvailablePaperSizes(capabilities, printRates),
    [printRates, capabilities]
  );
  const customMap = useMemo(
    () => getCustomPaperNameMap(capabilities),
    [capabilities?.customPaperSizes]
  );
  const effectivePaperSize = availableSizes.includes(config.paperSize)
    ? config.paperSize
    : availableSizes[0];

  React.useEffect(() => {
    if (smartPaperActive) return;
    const patched = reconcileConfigWithScaling(
      config,
      effectivePaperSize,
      isSinglePage,
      hasReliablePhysicalSize,
      capabilities,
      printRates
    );
    if (patched) onUpdate(patched);
  }, [
    smartPaperActive,
    effectivePaperSize,
    isSinglePage,
    hasReliablePhysicalSize,
    capabilities,
    printRates,
    config,
  ]);

  if (availableSizes.length === 0) {
    return (
      <div className="sf-field-label" style={{ color: '#94a3b8', padding: '8px 0' }}>
        No print sizes configured. Contact the shop for assistance.
      </div>
    );
  }
  const handleRateSelect = (colorMode: ColorMode, sides: PrintSides) => {
    if (!effectivePaperSize) return;
    onUpdate({
      ...config,
      paperSize: effectivePaperSize,
      colorMode,
      sides: isSinglePage ? 'single_sided' : sides,
    });
  };
  const showPaperSize = !adaptiveMode || availableSizes.length > 1;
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
        isSinglePage={isSinglePage}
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
                applyPaperSizeSelection(config, size, isSinglePage, capabilities, printRates)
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
        {showScaling && (
          <MorePrintOptionsSection
            scaling={config.scaling}
            allowExactScaling={hasReliablePhysicalSize}
            adaptiveMode={adaptiveMode}
            onChange={(scaling) => onUpdate({ ...config, scaling })}
          />
        )}
      </div>
    </div>
  );
}
