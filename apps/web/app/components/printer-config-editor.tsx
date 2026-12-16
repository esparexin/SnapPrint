'use client';

import React, { useState } from 'react';
import {
  CustomPaperSize,
  PaperSize,
  PrinterPrintMode,
  StudioPrintRatesContract,
} from '@snapprint/contracts';
import { resolveEffectivePrintMode } from '@snapprint/domain';
import { StudioPrinter } from '../../src/printer-client';
import { usePrinterConfigForm } from '../hooks/use-printer-config-form';
import { getNoticeBoxStyle } from './operator-portal-styles';
import {
  editorCardStyle,
  getBadgeStyle,
  getSaveBtnStyle,
  headerRowStyle,
} from './printer-config-styles';
import { PrinterPaperSizePicker } from './printer-paper-size-picker';
import { ShopPrintRatesFields } from './shop-print-rates-fields';

interface PrinterConfigEditorProps {
  studioId: string;
  printer: StudioPrinter;
  customSizes?: CustomPaperSize[];
  studioRates?: StudioPrintRatesContract;
  draftPrintMode?: PrinterPrintMode | null;
  onConfigSaved?: () => void | Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
  onCloseAfterSave?: () => void;
  saveTriggerRef?: React.MutableRefObject<(() => Promise<boolean>) | null>;
}

export function PrinterConfigEditor({
  studioId,
  printer,
  customSizes,
  studioRates,
  draftPrintMode,
  onConfigSaved,
  onDirtyChange,
  onCloseAfterSave,
  saveTriggerRef,
}: PrinterConfigEditorProps) {
  const {
    printMode,
    rates,
    setRates,
    sizes,
    draftCustomSizes,
    saving,
    notice,
    rateResetKey,
    setRateInputError,
    handleToggleSize,
    handleSaveCustomSize,
    handleDeleteCustomSize,
    persistConfiguration,
  } = usePrinterConfigForm({
    studioId,
    printer,
    customSizes,
    studioRates,
    draftPrintMode,
    onConfigSaved,
    onDirtyChange,
    onCloseAfterSave,
    saveTriggerRef,
  });

  const [selectedRateSize, setSelectedRateSize] = useState<PaperSize>(sizes[0] ?? 'A4');
  const activeRateSize: PaperSize = sizes.includes(selectedRateSize)
    ? selectedRateSize
    : (sizes[0] ?? 'A4');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await persistConfiguration(true);
  };

  const isColor = printer.isColorSupported;
  const isDuplex = printer.duplexSupport === 'supported';
  const effectiveMode = resolveEffectivePrintMode({ isColorSupported: isColor, printMode });
  const acceptsBw = effectiveMode === 'bw_only' || effectiveMode === 'both';
  const acceptsColor = isColor && (effectiveMode === 'color_only' || effectiveMode === 'both');

  return (
    <form onSubmit={handleSave} style={{ ...editorCardStyle, marginTop: '8px' }}>
      <div style={{ ...headerRowStyle, paddingBottom: '8px' }}>
        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Driver: {printer.driverName}</div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          <span style={getBadgeStyle(isColor, true)}>
            {isColor ? 'Color Supported' : 'Monochrome Only'}
          </span>
          <span style={getBadgeStyle(isDuplex, false)}>
            {isDuplex ? 'Duplex (Two-Sided)' : 'Single-Sided Only'}
          </span>
        </div>
      </div>

      {notice && (
        <div
          role={notice.kind === 'error' ? 'alert' : 'status'}
          style={{ ...getNoticeBoxStyle(notice.kind), marginTop: '8px' }}
        >
          {notice.text}
        </div>
      )}

      <PrinterPaperSizePicker
        selectedSizes={sizes}
        activeSize={activeRateSize}
        customSizes={draftCustomSizes}
        onSelectSize={setSelectedRateSize}
        onToggleSize={(size) => {
          const wasSelected = sizes.includes(size);
          if (handleToggleSize(size) && !wasSelected) setSelectedRateSize(size);
        }}
        onSaveCustomSize={(vals) => {
          const activeId = handleSaveCustomSize(vals);
          setSelectedRateSize(activeId);
        }}
        onDeleteCustomSize={handleDeleteCustomSize}
      />

      <ShopPrintRatesFields
        printRates={rates}
        supportedPaperSizes={sizes}
        activeSize={activeRateSize}
        hideSizeSelector
        customSizes={draftCustomSizes}
        supportsColor={acceptsColor}
        supportsBlackAndWhite={acceptsBw}
        supportsDuplex={isDuplex}
        resetKey={rateResetKey}
        onRateValidationChange={setRateInputError}
        onChange={setRates}
      />

      <div style={{ marginTop: '12px', display: 'flex', justifyContent: 'flex-end' }}>
        <button type="submit" disabled={saving} style={getSaveBtnStyle(saving)}>
          {saving ? 'Saving...' : 'Save Changes'}
        </button>
      </div>
    </form>
  );
}
