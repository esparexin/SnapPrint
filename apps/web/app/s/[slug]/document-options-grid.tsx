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
import { DocumentScalingSelect } from './document-scaling-select';
import { getPaperSizeButtonLabel } from './format-size-label';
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
  onUpdate: (updated: DocumentPrintConfig) => void;
}

export function DocumentOptionsGrid({
  config,
  pageCount,
  hasReliablePhysicalSize = true,
  printRates,
  capabilities,
  smartPaperActive = false,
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

  const handleRateSelect = (colorMode: ColorMode, sides: PrintSides) => {
    if (!effectivePaperSize) return;
    onUpdate({
      ...config,
      paperSize: effectivePaperSize,
      colorMode,
      sides: isSinglePage ? 'single_sided' : sides,
    });
  };

  if (availableSizes.length === 0) {
    return (
      <div className="sf-field-label" style={{ color: '#94a3b8', padding: '8px 0' }}>
        No print sizes configured. Contact the shop for assistance.
      </div>
    );
  }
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
        <div>
          <div className="sf-field-label">Paper Size</div>
          <div role="radiogroup" aria-label="Paper Size" className="sf-segmented-group">
            {availableSizes.map((size) => {
              const active = effectivePaperSize === size;
              const label = getPaperSizeButtonLabel(size, availableSizes.length === 1, customMap);
              return (
                <button
                  key={size}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() =>
                    onUpdate(
                      applyPaperSizeSelection(config, size, isSinglePage, capabilities, printRates)
                    )
                  }
                  className={active ? 'sf-seg-btn sf-seg-btn--active' : 'sf-seg-btn'}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
        {!smartPaperActive && (
          <DocumentOrientationSelect
            value={config.orientation}
            onChange={(orientation) => onUpdate({ ...config, orientation })}
          />
        )}
        {capabilities?.supportsAdvancedScaling === true && (
          <DocumentScalingSelect
            value={config.scaling}
            allowExactScaling={hasReliablePhysicalSize}
            onChange={(scaling) => onUpdate({ ...config, scaling })}
          />
        )}
      </div>
    </div>
  );
}
