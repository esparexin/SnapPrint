'use client';

import React, { useState } from 'react';
import {
  AdminPrinterConfigItem,
  AdminUpdatePrinterRequest,
  PaperSize,
  StudioPrintRatesContract,
} from '@snapprint/contracts';
import { DEFAULT_DOCUMENT_PRINT_RATES } from '@snapprint/domain';
import { ShopPrintRatesFields } from '../components/shop-print-rates-fields';
import { AdminPrinterSelectGrid } from './admin-printer-select-grid';
import { AdminPrinterCapsState, buildInitialPrinterCaps } from './admin-printer-selects';
import { AdminPrinterSizesPanel } from './admin-printer-sizes-panel';
import {
  adminBtnDanger,
  adminBtnPrimary,
  adminFormStackStyle,
  adminHeaderBetweenStyle,
  adminNoticeStyle,
  adminPrinterHeadingStyle,
} from './admin-printer-styles';

interface AdminPrinterConfigPanelProps {
  printer: AdminPrinterConfigItem;
  studioDefaultRates?: StudioPrintRatesContract;
  saving: boolean;
  onSave: (printerId: string, patch: AdminUpdatePrinterRequest) => Promise<void>;
  onDelete: (printerId: string) => Promise<void>;
  onCreateCustomSize: (
    printerId: string,
    payload: { name: string; width: number; height: number; unit: 'mm' | 'in' }
  ) => Promise<void>;
  onToggleCustomSize: (id: string, isEnabled: boolean) => Promise<void>;
  onDeleteCustomSize: (id: string) => Promise<void>;
}

export function AdminPrinterConfigPanel({
  printer,
  studioDefaultRates,
  saving,
  onSave,
  onDelete,
  onCreateCustomSize,
  onToggleCustomSize,
  onDeleteCustomSize,
}: AdminPrinterConfigPanelProps) {
  const [caps, setCaps] = useState<AdminPrinterCapsState>(() => buildInitialPrinterCaps(printer));
  const [sizes, setSizes] = useState<PaperSize[]>(printer.supportedPaperSizes);
  const [duplexSizes, setDuplexSizes] = useState<PaperSize[]>(printer.supportedDuplexSizes);
  const [rates, setRates] = useState<StudioPrintRatesContract>(
    printer.printRates || studioDefaultRates || DEFAULT_DOCUMENT_PRINT_RATES
  );
  const [localError, setLocalError] = useState<string | null>(null);

  const toggleSize = (size: PaperSize) => {
    setLocalError(null);
    if (!sizes.includes(size)) return setSizes([...sizes, size]);
    if (sizes.length <= 1) return setLocalError('At least one paper size must remain enabled.');
    setSizes(sizes.filter((s) => s !== size));
    setDuplexSizes(duplexSizes.filter((s) => s !== size));
  };
  const toggleDuplex = (s: PaperSize) =>
    setDuplexSizes((p) => (p.includes(s) ? p.filter((x) => x !== s) : [...p, s]));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const effectivePrintMode = caps.isColor ? caps.printMode : 'bw_only';
    await onSave(printer.id, {
      isEnabled: caps.isEnabled,
      role: caps.role,
      isColorSupported: caps.isColor,
      printMode: effectivePrintMode,
      duplexSupport: caps.duplexSupport,
      supportedPaperSizes: sizes,
      supportedDuplexSizes: caps.duplexSupport === 'supported' ? duplexSizes : [],
      printRates: rates,
    });
  };

  const acceptsColor =
    caps.isColor && (caps.printMode === 'color_only' || caps.printMode === 'both');
  const acceptsBw = !caps.isColor || caps.printMode === 'bw_only' || caps.printMode === 'both';

  return (
    <form onSubmit={handleSave} style={adminFormStackStyle}>
      <div style={adminHeaderBetweenStyle}>
        <div style={{ minWidth: 0 }}>
          <h4 style={adminPrinterHeadingStyle}>{printer.name}</h4>
          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
            Driver: {printer.driverName} &bull; Capability Source: {printer.capabilityProvenance}
          </div>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() => onDelete(printer.id)}
          style={adminBtnDanger}
        >
          Remove Printer
        </button>
      </div>
      {localError && (
        <div role="alert" style={adminNoticeStyle('error')}>
          {localError}
        </div>
      )}
      <AdminPrinterSelectGrid
        printerId={printer.id}
        caps={caps}
        onChange={(patch) => setCaps((prev) => ({ ...prev, ...patch }))}
      />
      <AdminPrinterSizesPanel
        printerId={printer.id}
        selectedSizes={sizes}
        selectedDuplexSizes={duplexSizes}
        customSizes={printer.customPaperSizes}
        isDuplexSupported={caps.duplexSupport === 'supported'}
        saving={saving}
        onToggleStandardSize={toggleSize}
        onToggleDuplexSize={toggleDuplex}
        onCreateCustomSize={(p) => onCreateCustomSize(printer.id, p)}
        onToggleCustomSize={onToggleCustomSize}
        onDeleteCustomSize={onDeleteCustomSize}
      />
      <ShopPrintRatesFields
        printRates={rates}
        supportedPaperSizes={sizes}
        customSizes={printer.customPaperSizes}
        supportsColor={acceptsColor}
        supportsBlackAndWhite={acceptsBw}
        supportsDuplex={caps.duplexSupport === 'supported'}
        onChange={setRates}
      />
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button type="submit" disabled={saving} style={adminBtnPrimary(saving)}>
          {saving ? 'Saving...' : `Save ${printer.name} Configuration`}
        </button>
      </div>
    </form>
  );
}
