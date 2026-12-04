'use client';

import React, { useId, useMemo } from 'react';
import {
  ColorMode,
  DocumentPrintConfig,
  PrintSides,
  StudioPrintRatesContract,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import { DocumentRateSelector } from './document-rate-selector';
import { getPaperSizeButtonLabel } from './format-size-label';
import {
  GRID_STYLE,
  SELECT_STYLE,
  applyPaperSizeSelection,
  reconcileOptionModes,
  resolveAvailablePaperSizes,
} from './document-options-helpers';

interface DocumentOptionsGridProps {
  config: DocumentPrintConfig;
  pageCount?: number;
  printRates?: StudioPrintRatesContract;
  capabilities?: StudioPublicCapabilities;
  onUpdate: (updated: DocumentPrintConfig) => void;
}

export function DocumentOptionsGrid({
  config,
  pageCount,
  printRates,
  capabilities,
  onUpdate,
}: DocumentOptionsGridProps) {
  const orientationId = useId();
  const isSinglePage = pageCount === 1;

  const availableSizes = useMemo(
    () => resolveAvailablePaperSizes(capabilities, printRates),
    [printRates, capabilities]
  );

  const customMap = useMemo(
    () => new Map(capabilities?.customPaperSizes?.map((c) => [c.id, c.name])),
    [capabilities?.customPaperSizes]
  );

  const effectivePaperSize = availableSizes.includes(config.paperSize)
    ? config.paperSize
    : availableSizes[0];

  React.useEffect(() => {
    const patched = reconcileOptionModes(
      config,
      effectivePaperSize,
      isSinglePage,
      capabilities,
      printRates
    );
    if (patched) onUpdate(patched);
  }, [effectivePaperSize, isSinglePage, capabilities, printRates, config]);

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
        <div>
          <label htmlFor={orientationId} className="sf-field-label">
            Orientation
          </label>
          <select
            id={orientationId}
            aria-label="Orientation"
            className="sf-select-control"
            value={config.orientation}
            onChange={(e) =>
              onUpdate({
                ...config,
                orientation: e.target.value as 'portrait' | 'landscape' | 'auto',
              })
            }
            style={SELECT_STYLE}
          >
            <option value="portrait">Portrait</option>
            <option value="landscape">Landscape</option>
            <option value="auto">Auto</option>
          </select>
        </div>
      </div>
    </div>
  );
}
