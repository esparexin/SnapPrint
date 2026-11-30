'use client';

import React from 'react';
import { SheetPricingRate } from '@snapprint/domain';
import { ControlledNumericInput } from './controlled-numeric-input';

interface ShopRateInputsGridProps {
  bwRates?: SheetPricingRate;
  colorRates?: SheetPricingRate;
  supportsColor?: boolean;
  supportsBw?: boolean;
  supportsDuplex?: boolean;
  onUpdateBwRate: (side: 'singleSidedMinor' | 'doubleSidedMinor', rupees: number) => void;
  onUpdateColorRate: (side: 'singleSidedMinor' | 'doubleSidedMinor', rupees: number) => void;
}

export function ShopRateInputsGrid({
  bwRates,
  colorRates,
  supportsColor = true,
  supportsBw = true,
  supportsDuplex = true,
  onUpdateBwRate,
  onUpdateColorRate,
}: ShopRateInputsGridProps) {
  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '8px 10px',
    fontSize: '16px', // Prevents iOS mobile auto-zoom
    border: '1px solid #cbd5e1',
    borderRadius: '6px',
    boxSizing: 'border-box',
    marginTop: '4px',
  };

  const bwFields = [
    {
      id: 'rate-bw-single',
      label: 'B&W Single (₹/page)',
      side: 'singleSidedMinor' as const,
      def: 200,
      aria: 'Black and white single-sided rate in Rupees',
      show: supportsBw,
    },
    {
      id: 'rate-bw-duplex',
      label: 'B&W Duplex (₹/sheet)',
      side: 'doubleSidedMinor' as const,
      def: 300,
      aria: 'Black and white back-to-back duplex rate in Rupees',
      show: supportsBw && supportsDuplex,
    },
  ].filter((f) => f.show);

  const colorFields = [
    {
      id: 'rate-color-single',
      label: 'Color Single (₹/page)',
      side: 'singleSidedMinor' as const,
      def: 1000,
      aria: 'Color single-sided rate in Rupees',
      show: supportsColor,
    },
    {
      id: 'rate-color-duplex',
      label: 'Color Duplex (₹/sheet)',
      side: 'doubleSidedMinor' as const,
      def: 1800,
      aria: 'Color back-to-back duplex rate in Rupees',
      show: supportsColor && supportsDuplex,
    },
  ].filter((f) => f.show);

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
        gap: '10px',
        marginTop: '8px',
      }}
    >
      {bwFields.map((f) => (
        <div
          key={f.side}
          style={{
            padding: '10px',
            backgroundColor: '#f8fafc',
            borderRadius: '6px',
            border: '1px solid #e2e8f0',
          }}
        >
          <label
            htmlFor={f.id}
            style={{ fontSize: '0.75rem', fontWeight: 700, color: '#334155', display: 'block' }}
          >
            {f.label}
          </label>
          <ControlledNumericInput
            id={f.id}
            allowDecimals
            min={0}
            style={inputStyle}
            value={(bwRates?.[f.side] ?? f.def) / 100}
            onChange={(val) => onUpdateBwRate(f.side, typeof val === 'number' ? val : 0)}
            aria-label={f.aria}
          />
        </div>
      ))}

      {colorFields.map((f) => (
        <div
          key={f.side}
          style={{
            padding: '10px',
            backgroundColor: '#fdf4ff',
            borderRadius: '6px',
            border: '1px solid #f5d0fe',
          }}
        >
          <label
            htmlFor={f.id}
            style={{ fontSize: '0.75rem', fontWeight: 700, color: '#86198f', display: 'block' }}
          >
            {f.label}
          </label>
          <ControlledNumericInput
            id={f.id}
            allowDecimals
            min={0}
            style={inputStyle}
            value={(colorRates?.[f.side] ?? f.def) / 100}
            onChange={(val) => onUpdateColorRate(f.side, typeof val === 'number' ? val : 0)}
            aria-label={f.aria}
          />
        </div>
      ))}
    </div>
  );
}
