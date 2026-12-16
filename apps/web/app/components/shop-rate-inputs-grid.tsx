'use client';

import React from 'react';
import { SheetPricingRate } from '@snapprint/domain';
import { ShopRateFieldCard } from './shop-rate-field-card';

type RegularSide = 'singleSidedMinor' | 'doubleSidedMinor';
type FirstPrintSide = 'firstPrintSingleSidedMinor' | 'firstPrintDoubleSidedMinor';

interface ShopRateInputsGridProps {
  bwRates?: SheetPricingRate;
  colorRates?: SheetPricingRate;
  supportsColor?: boolean;
  supportsBw?: boolean;
  supportsDuplex?: boolean;
  showFirstPrintPricing?: boolean;
  emptyFieldKeys?: ReadonlySet<string>;
  onUpdateBwRate: (side: RegularSide, rupees: number | undefined) => void;
  onUpdateColorRate: (side: RegularSide, rupees: number | undefined) => void;
  onUpdateBwFirstPrintRate?: (side: FirstPrintSide, rupees: number | undefined) => void;
  onUpdateColorFirstPrintRate?: (side: FirstPrintSide, rupees: number | undefined) => void;
}

export function ShopRateInputsGrid({
  bwRates,
  colorRates,
  supportsColor = true,
  supportsBw = true,
  supportsDuplex = true,
  showFirstPrintPricing = false,
  emptyFieldKeys,
  onUpdateBwRate,
  onUpdateColorRate,
  onUpdateBwFirstPrintRate,
  onUpdateColorFirstPrintRate,
}: ShopRateInputsGridProps) {
  const fields = [
    {
      id: 'rate-bw-single',
      label: 'B&W Single (₹/page)',
      side: 'singleSidedMinor' as const,
      firstSide: 'firstPrintSingleSidedMinor' as const,
      def: 200,
      aria: 'Black and white single-sided rate in Rupees',
      show: supportsBw,
      isColor: false,
      rates: bwRates,
      onRegular: onUpdateBwRate,
      onFirst: onUpdateBwFirstPrintRate,
    },
    {
      id: 'rate-bw-duplex',
      label: 'B&W Duplex (₹/sheet)',
      side: 'doubleSidedMinor' as const,
      firstSide: 'firstPrintDoubleSidedMinor' as const,
      def: 300,
      aria: 'Black and white back-to-back duplex rate in Rupees',
      show: supportsBw && supportsDuplex,
      isColor: false,
      rates: bwRates,
      onRegular: onUpdateBwRate,
      onFirst: onUpdateBwFirstPrintRate,
    },
    {
      id: 'rate-color-single',
      label: 'Color Single (₹/page)',
      side: 'singleSidedMinor' as const,
      firstSide: 'firstPrintSingleSidedMinor' as const,
      def: 1000,
      aria: 'Color single-sided rate in Rupees',
      show: supportsColor,
      isColor: true,
      rates: colorRates,
      onRegular: onUpdateColorRate,
      onFirst: onUpdateColorFirstPrintRate,
    },
    {
      id: 'rate-color-duplex',
      label: 'Color Duplex (₹/sheet)',
      side: 'doubleSidedMinor' as const,
      firstSide: 'firstPrintDoubleSidedMinor' as const,
      def: 1800,
      aria: 'Color back-to-back duplex rate in Rupees',
      show: supportsColor && supportsDuplex,
      isColor: true,
      rates: colorRates,
      onRegular: onUpdateColorRate,
      onFirst: onUpdateColorFirstPrintRate,
    },
  ].filter((f) => f.show);

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
        gap: '10px',
        marginTop: '8px',
      }}
    >
      {fields.map((f) => {
        const modeKey = f.isColor ? 'color' : 'black_and_white';
        const isEmpty = emptyFieldKeys?.has(`${modeKey}:${f.side}`) ?? false;
        return (
          <ShopRateFieldCard
            key={f.id}
            id={f.id}
            label={f.label}
            ariaLabel={f.aria}
            regularMinor={isEmpty ? undefined : (f.rates?.[f.side] ?? f.def)}
            firstPrintMinor={f.rates?.[f.firstSide]}
            showFirstPrint={showFirstPrintPricing}
            isColor={f.isColor}
            onChangeRegular={(rs) => f.onRegular(f.side, rs)}
            onChangeFirstPrint={f.onFirst ? (rs) => f.onFirst!(f.firstSide, rs) : undefined}
          />
        );
      })}
    </div>
  );
}
