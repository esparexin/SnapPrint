'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CustomPaperSize, PaperSize, StudioPrintRatesContract } from '@snapprint/contracts';
import { DEFAULT_DOCUMENT_PRINT_RATES } from '@snapprint/domain';
import { StudioPrinter } from '../../src/printer-client';
import {
  applyCustomSizeDraft,
  type CustomSizeDraftValues,
  isPrinterFormDirty,
  removeCustomSizeDraft,
  saveFullPrinterConfig,
} from '../../src/printer-custom-size-sync';
import { useAutoDismiss } from './use-auto-dismiss';

interface UsePrinterConfigFormArgs {
  studioId: string;
  printer: StudioPrinter;
  customSizes?: CustomPaperSize[];
  studioRates?: StudioPrintRatesContract;
  onConfigSaved?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  onCloseAfterSave?: () => void;
  saveTriggerRef?: React.MutableRefObject<(() => Promise<boolean>) | null>;
}

const MIN_SIZE_ERR = 'At least one paper size must remain enabled for this printer.';

export function usePrinterConfigForm({
  studioId,
  printer,
  customSizes = [],
  studioRates,
  onConfigSaved,
  onDirtyChange,
  onCloseAfterSave,
  saveTriggerRef,
}: UsePrinterConfigFormArgs) {
  const initialRates = useMemo(
    () => printer.printRates || studioRates || DEFAULT_DOCUMENT_PRINT_RATES,
    [printer.printRates, studioRates]
  );
  const initialSizes = useMemo<PaperSize[]>(
    () => printer.supportedPaperSizes || ['A4'],
    [printer.supportedPaperSizes]
  );
  const [rates, setRates] = useState<StudioPrintRatesContract>(initialRates);
  const [sizes, setSizes] = useState<PaperSize[]>(initialSizes);
  const [draftCustomSizes, setDraftCustomSizes] = useState<CustomPaperSize[]>(customSizes);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'error' | 'saved'; text: string } | null>(null);

  useAutoDismiss(notice?.kind === 'saved' ? notice : null, () => setNotice(null));

  const hasUnsavedChanges = useMemo(
    () =>
      isPrinterFormDirty(sizes, initialSizes, rates, initialRates, draftCustomSizes, customSizes),
    [sizes, initialSizes, rates, initialRates, draftCustomSizes, customSizes]
  );

  useEffect(() => {
    onDirtyChange?.(hasUnsavedChanges);
  }, [hasUnsavedChanges, onDirtyChange]);

  const handleToggleSize = (size: PaperSize) => {
    if (sizes.includes(size) && sizes.length <= 1) {
      return setNotice({ kind: 'error', text: MIN_SIZE_ERR });
    }
    setNotice(null);
    setSizes((prev) => (prev.includes(size) ? prev.filter((s) => s !== size) : [...prev, size]));
  };

  const handleSaveCustomSize = (values: CustomSizeDraftValues) => {
    setNotice(null);
    const next = applyCustomSizeDraft(studioId, printer.id, values, draftCustomSizes, sizes);
    setDraftCustomSizes(next.customSizes);
    setSizes(next.sizes);
  };

  const handleDeleteCustomSize = (id: string) => {
    const next = removeCustomSizeDraft(id, draftCustomSizes, sizes, rates);
    if (!next) return setNotice({ kind: 'error', text: MIN_SIZE_ERR });
    setNotice(null);
    setDraftCustomSizes(next.customSizes);
    setSizes(next.sizes);
    setRates(next.rates);
  };

  const persistConfiguration = useCallback(
    async (closeOnSuccess: boolean): Promise<boolean> => {
      setSaving(true);
      setNotice(null);
      try {
        await saveFullPrinterConfig(studioId, printer, customSizes, draftCustomSizes, sizes, rates);
        onConfigSaved?.();
        if (closeOnSuccess) onCloseAfterSave?.();
        return true;
      } catch (err) {
        setNotice({
          kind: 'error',
          text: err instanceof Error ? err.message : 'Failed to save configuration.',
        });
        return false;
      } finally {
        setSaving(false);
      }
    },
    [
      studioId,
      printer,
      customSizes,
      draftCustomSizes,
      sizes,
      rates,
      onConfigSaved,
      onCloseAfterSave,
    ]
  );

  useEffect(() => {
    if (!saveTriggerRef) return;
    saveTriggerRef.current = () => persistConfiguration(false);
    return () => {
      saveTriggerRef.current = null;
    };
  }, [saveTriggerRef, persistConfiguration]);

  return {
    rates,
    setRates,
    sizes,
    draftCustomSizes,
    saving,
    notice,
    hasUnsavedChanges,
    handleToggleSize,
    handleSaveCustomSize,
    handleDeleteCustomSize,
    persistConfiguration,
  };
}
