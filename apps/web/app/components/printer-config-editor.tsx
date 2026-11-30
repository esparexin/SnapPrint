'use client';

import React, { useState } from 'react';
import { CustomPaperSize, PaperSize, StudioPrintRatesContract } from '@snapprint/contracts';
import { DEFAULT_DOCUMENT_PRINT_RATES } from '@snapprint/domain';
import { updatePrinterConfiguration } from '../../src/printer-capability-client';
import { StudioPrinter } from '../../src/printer-client';
import { useAutoDismiss } from '../hooks/use-auto-dismiss';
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
  onConfigSaved?: () => void;
}

export function PrinterConfigEditor({
  studioId,
  printer,
  customSizes,
  studioRates,
  onConfigSaved,
}: PrinterConfigEditorProps) {
  const initialRates = printer.printRates || studioRates || DEFAULT_DOCUMENT_PRINT_RATES;
  const [rates, setRates] = useState<StudioPrintRatesContract>(initialRates);
  const [sizes, setSizes] = useState<PaperSize[]>(printer.supportedPaperSizes || ['A4']);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'error' | 'saved'; text: string } | null>(null);

  useAutoDismiss(notice?.kind === 'saved' ? notice : null, () => setNotice(null));

  const handleToggleSize = (size: PaperSize) => {
    if (sizes.includes(size)) {
      if (sizes.length <= 1) {
        setNotice({
          kind: 'error',
          text: 'At least one paper size must remain enabled for this printer.',
        });
        return;
      }
      setSizes(sizes.filter((s) => s !== size));
    } else {
      setSizes([...sizes, size]);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const isDup = printer.duplexSupport === 'supported';
      await updatePrinterConfiguration(studioId, printer.id, {
        supportedPaperSizes: sizes,
        supportedDuplexSizes: isDup ? sizes : [],
        printRates: rates,
      });
      setNotice({ kind: 'saved', text: `✓ Configuration saved for ${printer.name}.` });
      onConfigSaved?.();
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to save configuration.',
      });
    } finally {
      setSaving(false);
    }
  };

  const isColor = printer.isColorSupported;
  const isDuplex = printer.duplexSupport === 'supported';

  return (
    <form onSubmit={handleSave} style={editorCardStyle}>
      <div style={headerRowStyle}>
        <div>
          <h4 style={{ margin: 0, fontSize: '0.9375rem', fontWeight: 700, color: '#0f172a' }}>
            {printer.name}
          </h4>
          <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
            Driver: {printer.driverName}
          </span>
        </div>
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
          style={{ ...getNoticeBoxStyle(notice.kind), marginTop: '10px' }}
        >
          {notice.text}
        </div>
      )}

      <PrinterPaperSizePicker
        selectedSizes={sizes}
        customSizes={customSizes}
        onToggleSize={handleToggleSize}
      />

      <ShopPrintRatesFields
        printRates={rates}
        supportedPaperSizes={sizes}
        customSizes={customSizes}
        supportsColor={isColor}
        supportsBlackAndWhite={true}
        supportsDuplex={isDuplex}
        onChange={setRates}
      />

      <div style={{ marginTop: '14px', display: 'flex', justifyContent: 'flex-end' }}>
        <button type="submit" disabled={saving} style={getSaveBtnStyle(saving)}>
          {saving ? 'Saving...' : `Save Configuration for ${printer.name}`}
        </button>
      </div>
    </form>
  );
}
