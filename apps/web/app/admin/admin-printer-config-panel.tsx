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
import { AdminPrinterSizesPanel } from './admin-printer-sizes-panel';
import {
  AdminPrinterCapsState,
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
  const [caps, setCaps] = useState<AdminPrinterCapsState>({
    isEnabled: printer.isEnabled,
    role: printer.role,
    isColor: printer.isColorSupported,
    duplexSupport: printer.duplexSupport,
  });
  const [sizes, setSizes] = useState<PaperSize[]>(printer.supportedPaperSizes);
  const [duplexSizes, setDuplexSizes] = useState<PaperSize[]>(printer.supportedDuplexSizes);
  const [rates, setRates] = useState<StudioPrintRatesContract>(
    printer.printRates || studioDefaultRates || DEFAULT_DOCUMENT_PRINT_RATES
  );
  const [localError, setLocalError] = useState<string | null>(null);

  const handleToggleSize = (size: PaperSize) => {
    setLocalError(null);
    if (sizes.includes(size)) {
      if (sizes.length <= 1) {
        setLocalError('At least one paper size must remain enabled for this printer.');
        return;
      }
      setSizes(sizes.filter((s) => s !== size));
      setDuplexSizes(duplexSizes.filter((s) => s !== size));
    } else {
      setSizes([...sizes, size]);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    await onSave(printer.id, {
      isEnabled: caps.isEnabled,
      role: !caps.isColor && caps.role === 'active_color' ? 'active_bw' : caps.role,
      isColorSupported: caps.isColor,
      duplexSupport: caps.duplexSupport,
      supportedPaperSizes: sizes,
      supportedDuplexSizes: caps.duplexSupport === 'supported' ? duplexSizes : [],
      printRates: rates,
    });
  };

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
        onToggleStandardSize={handleToggleSize}
        onToggleDuplexSize={(s) =>
          setDuplexSizes((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]))
        }
        onCreateCustomSize={(p) => onCreateCustomSize(printer.id, p)}
        onToggleCustomSize={onToggleCustomSize}
        onDeleteCustomSize={onDeleteCustomSize}
      />
      <ShopPrintRatesFields
        printRates={rates}
        supportedPaperSizes={sizes}
        customSizes={printer.customPaperSizes}
        supportsColor={caps.isColor}
        supportsBlackAndWhite={true}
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
