'use client';

import React, { useState } from 'react';
import { CustomPaperSize, Studio } from '@snapprint/contracts';
import { StudioPrinter } from '../../src/printer-client';
import { PrinterConfigEditor } from './printer-config-editor';
import { getPrinterTabStyle } from './printer-config-styles';
import { StudioDefaultRatesSection } from './studio-default-rates-section';

interface PrinterPageSetupSectionProps {
  studioId: string;
  printers: StudioPrinter[];
  studio: Studio;
  customSizes?: CustomPaperSize[];
  enabledSizes?: string[];
  onRefresh?: () => void;
}

export function PrinterPageSetupSection({
  studioId,
  printers,
  studio,
  customSizes,
  enabledSizes,
  onRefresh,
}: PrinterPageSetupSectionProps) {
  const [selectedPrinterId, setSelectedPrinterId] = useState<string>(printers[0]?.id || '');

  if (printers.length === 0) {
    return (
      <StudioDefaultRatesSection
        studioId={studioId}
        studio={studio}
        customSizes={customSizes}
        enabledSizes={enabledSizes}
        onSaved={onRefresh}
      />
    );
  }

  const activePrinter = printers.find((p) => p.id === selectedPrinterId) || printers[0];

  return (
    <div style={{ borderTop: '2px solid #e2e8f0', paddingTop: '16px', marginTop: '12px' }}>
      <div style={{ marginBottom: '12px' }}>
        <h4 style={{ margin: 0, fontSize: '0.9375rem', fontWeight: 700, color: '#0f172a' }}>
          Printer Configuration &amp; Pricing
        </h4>
        <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
          Select a printer to independently configure its supported paper sizes, print modes, and
          pricing.
        </span>
      </div>

      <div
        role="tablist"
        aria-label="Studio Printers"
        style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}
      >
        {printers.map((p) => {
          const isSelected = p.id === activePrinter.id;
          const roleLabel =
            p.role === 'active_color' ? 'Color' : p.role === 'active_bw' ? 'B&W' : 'Standby';

          return (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setSelectedPrinterId(p.id)}
              style={getPrinterTabStyle(isSelected)}
            >
              <span
                style={{
                  width: '8px',
                  height: '8px',
                  borderRadius: '50%',
                  backgroundColor: p.status === 'online' ? '#10b981' : '#94a3b8',
                  display: 'inline-block',
                }}
              />
              <span>{p.name}</span>
              <span
                style={{
                  fontSize: '10px',
                  padding: '1px 5px',
                  borderRadius: '3px',
                  backgroundColor: isSelected ? 'rgba(255,255,255,0.25)' : '#e2e8f0',
                  color: isSelected ? '#ffffff' : '#475569',
                }}
              >
                {roleLabel}
              </span>
            </button>
          );
        })}
      </div>

      <PrinterConfigEditor
        key={activePrinter.id}
        studioId={studioId}
        printer={activePrinter}
        customSizes={customSizes}
        studioRates={studio.settings?.printRates}
        onConfigSaved={onRefresh}
      />
    </div>
  );
}
