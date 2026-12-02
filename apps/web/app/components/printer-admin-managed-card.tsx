'use client';

import React from 'react';
import {
  CustomPaperSize,
  PaperSize,
  STANDARD_PAPER_CATALOGUE,
  StudioPrintRatesContract,
} from '@snapprint/contracts';
import {
  DEFAULT_DOCUMENT_PRINT_RATES,
  resolveEffectivePrintMode,
  resolveFormatLabel,
} from '@snapprint/domain';
import { StudioPrinter } from '../../src/printer-client';
import { adminSyncBadgeStyle, editorCardStyle, headerRowStyle } from './printer-config-styles';

interface PrinterAdminManagedCardProps {
  printer: StudioPrinter;
  customSizes?: CustomPaperSize[];
  studioRates?: StudioPrintRatesContract;
}

const cellStyle: React.CSSProperties = { padding: '6px 8px' };
const formatRs = (minor?: number) => {
  if (typeof minor !== 'number') return '—';
  const rs = minor / 100;
  return Number.isInteger(rs) ? `₹${rs}` : `₹${rs.toFixed(2)}`;
};

export function PrinterAdminManagedCard({
  printer,
  customSizes = [],
  studioRates,
}: PrinterAdminManagedCardProps) {
  const rates = printer.printRates || studioRates || DEFAULT_DOCUMENT_PRINT_RATES;
  const enabledSizes = printer.supportedPaperSizes || ['A4'];
  const isDuplex = printer.duplexSupport === 'supported';
  const printMode = resolveEffectivePrintMode(printer);
  const acceptsBw = printMode === 'bw_only' || printMode === 'both';
  const acceptsColor =
    printer.isColorSupported && (printMode === 'color_only' || printMode === 'both');
  const modeLabel =
    printMode === 'bw_only'
      ? 'B&W Only'
      : printMode === 'color_only'
        ? 'Colour Only'
        : 'B&W & Colour';
  const disabledStandard = STANDARD_PAPER_CATALOGUE.filter(
    (s) => !enabledSizes.includes(s.id as PaperSize)
  );
  const customSummaries = customSizes.map(({ id, name, width, height, unit }) => ({
    id,
    name,
    width,
    height,
    unit,
  }));

  return (
    <div style={{ ...editorCardStyle, display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div style={headerRowStyle}>
        <div>
          <strong style={{ fontSize: '0.9375rem', color: '#0f172a' }}>{printer.name}</strong>
          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
            {printer.isEnabled === false ? 'Disabled by Admin' : 'Enabled'} &bull; {modeLabel}{' '}
            &bull; {isDuplex ? 'Duplex Supported' : 'Single-Sided Only'}
          </div>
        </div>
        <span style={adminSyncBadgeStyle}>Synced from Platform Admin</span>
      </div>

      <div>
        <div
          style={{ fontSize: '0.75rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}
        >
          Enabled Paper Sizes &amp; Configured Rates
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8125rem' }}>
            <thead>
              <tr
                style={{ borderBottom: '1px solid #e2e8f0', color: '#475569', textAlign: 'left' }}
              >
                <th style={cellStyle}>Paper Size</th>
                {acceptsBw && <th style={cellStyle}>B&amp;W Single</th>}
                {acceptsBw && isDuplex && <th style={cellStyle}>B&amp;W Duplex</th>}
                {acceptsColor && <th style={cellStyle}>Color Single</th>}
                {acceptsColor && isDuplex && <th style={cellStyle}>Color Duplex</th>}
              </tr>
            </thead>
            <tbody>
              {enabledSizes.map((size) => {
                const fallback =
                  DEFAULT_DOCUMENT_PRINT_RATES[size] || DEFAULT_DOCUMENT_PRINT_RATES.A4;
                const r = rates[size] || fallback;
                return (
                  <tr key={size} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ ...cellStyle, fontWeight: 600 }}>
                      {resolveFormatLabel(size, customSummaries)}
                    </td>
                    {acceptsBw && (
                      <td style={cellStyle}>{formatRs(r.black_and_white?.singleSidedMinor)}</td>
                    )}
                    {acceptsBw && isDuplex && (
                      <td style={cellStyle}>{formatRs(r.black_and_white?.doubleSidedMinor)}</td>
                    )}
                    {acceptsColor && (
                      <td style={cellStyle}>{formatRs(r.color?.singleSidedMinor)}</td>
                    )}
                    {acceptsColor && isDuplex && (
                      <td style={cellStyle}>{formatRs(r.color?.doubleSidedMinor)}</td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {(disabledStandard.length > 0 || customSizes.some((c) => !c.isEnabled)) && (
        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
          <strong>Disabled / Unavailable Sizes:</strong>{' '}
          {[
            ...disabledStandard.map((s) => s.name),
            ...customSizes.filter((c) => !c.isEnabled).map((c) => c.name),
          ].join(', ')}
        </div>
      )}
    </div>
  );
}
