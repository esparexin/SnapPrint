'use client';

import React, { useMemo } from 'react';
import {
  ColorMode, DocumentPrintConfig, PaperSize, PaperSizeSchema,
  PrintSides, StudioPrintRatesContract, StudioPublicCapabilities,
} from '@snapprint/contracts';
import { DocumentRateSelector } from './document-rate-selector';
import { getPaperSizeButtonLabel } from './format-size-label';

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
  const isSinglePage = pageCount === 1;

  const availableSizes = useMemo(() => {
    const valid = (s: string[]) =>
      s.filter((k) => PaperSizeSchema.safeParse(k).success) as PaperSize[];
    const caps = valid(capabilities?.supportedPaperSizes ?? []);
    return caps.length > 0 ? caps : valid(Object.keys(printRates || {}));
  }, [printRates, capabilities]);

  const customMap = useMemo(
    () => new Map(capabilities?.customPaperSizes?.map((c) => [c.id, c.name])),
    [capabilities?.customPaperSizes]
  );

  const effectivePaperSize = availableSizes.includes(config.paperSize)
    ? config.paperSize
    : availableSizes[0];

  const hasColorRate = Boolean(printRates?.[effectivePaperSize]?.color || printRates?.A4?.color);
  const isColorSupported = Boolean(
    capabilities ? capabilities.supportsColor && (hasColorRate || !printRates) : hasColorRate
  );

  React.useEffect(() => {
    if (!isColorSupported && config.colorMode === 'color') {
      onUpdate({ ...config, colorMode: 'black_and_white' });
    }
  }, [isColorSupported, config.colorMode]);

  function handleRateSelect(colorMode: ColorMode, sides: PrintSides) {
    if (!effectivePaperSize) return;
    onUpdate({
      ...config,
      paperSize: effectivePaperSize,
      colorMode,
      sides: isSinglePage ? 'single_sided' : sides,
    });
  }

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
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
          gap: '8px',
          marginBottom: '10px',
        }}
      >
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
                  onClick={() => onUpdate({ ...config, paperSize: size })}
                  className={active ? 'sf-seg-btn sf-seg-btn--active' : 'sf-seg-btn'}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
        <div>
          <label htmlFor="orientation-select" className="sf-field-label">
            Orientation
          </label>
          <select
            id="orientation-select"
            aria-label="Orientation"
            value={config.orientation}
            onChange={(e) =>
              onUpdate({
                ...config,
                orientation: e.target.value as 'portrait' | 'landscape' | 'auto',
              })
            }
            style={{
              width: '100%',
              padding: '6px 10px',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              fontSize: '13px',
              color: '#1e293b',
              cursor: 'pointer',
              height: '34px',
            }}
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
