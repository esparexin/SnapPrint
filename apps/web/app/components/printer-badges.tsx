'use client';

import React from 'react';
import { CustomPaperSize } from '@snapprint/contracts';
import { resolveFormatLabel } from '@snapprint/domain';
import { StudioPrinter } from '../../src/printer-client';
import { DUPLEX_BADGES, printerPill, UNVERIFIED_DUPLEX } from './operator-portal-styles';

interface PrinterBadgesProps {
  printer: StudioPrinter;
  customSizes?: CustomPaperSize[];
  onConfirmDuplex?: (printer: StudioPrinter) => void;
}

export function PrinterBadges({ printer, customSizes, onConfirmDuplex }: PrinterBadgesProps) {
  const duplexBadge =
    (printer.duplexSupport && DUPLEX_BADGES[printer.duplexSupport]) || UNVERIFIED_DUPLEX;
  const needsDuplexVerify =
    Boolean(onConfirmDuplex) &&
    (printer.duplexSupport === 'unknown' || printer.capabilityProvenance === 'unverified');

  return (
    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
      <span
        style={printerPill(
          printer.isColorSupported ? '#fef3c7' : '#f1f5f9',
          printer.isColorSupported ? '#92400e' : '#475569'
        )}
      >
        {printer.isColorSupported ? 'Color' : 'Monochrome (B&W)'}
      </span>
      <span style={printerPill(duplexBadge.bg, duplexBadge.fg)}>{duplexBadge.label}</span>
      {needsDuplexVerify && (
        <button
          type="button"
          className="portal-touch-btn"
          onClick={() => onConfirmDuplex?.(printer)}
          style={printerPill('#fef3c7', '#92400e', true)}
        >
          Confirm Duplex
        </button>
      )}
      {printer.supportedPaperSizes.map((size) => {
        const match = size.startsWith('cps_') ? customSizes?.find((c) => c.id === size) : undefined;
        const name = resolveFormatLabel(size, customSizes);
        return (
          <span
            key={size}
            title={match ? `${name} (${size})` : size}
            style={{
              fontSize: '11px',
              padding: '2px 6px',
              borderRadius: '4px',
              fontWeight: match ? 600 : 400,
              backgroundColor: match ? '#e0f2fe' : '#f1f5f9',
              color: match ? '#0369a1' : '#475569',
            }}
          >
            {name}
          </span>
        );
      })}
    </div>
  );
}
