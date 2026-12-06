'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CustomPaperSize, PaperSize, StudioPrintRatesContract } from '@snapprint/contracts';
import { StudioPrinter } from '../../src/printer-client';
import {
  applyCustomSizeDraft,
  buildInitialPrinterFormState,
  type CustomSizeDraftValues,
  isPrinterFormDirty,
  removeCustomSizeDraft,
  sanitizeRatesForPrinter,
  saveFullPrinterConfig,
} from '../../src/printer-custom-size-sync';
import { useAutoDismiss } from './use-auto-dismiss';

interface UsePrinterConfigFormArgs {
  studioId: string;
  printer: StudioPrinter;
  customSizes?: CustomPaperSize[];
  studioRates?: StudioPrintRatesContract;
  onConfigSaved?: () => void | Promise<void>;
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
  const { initialRates, initialSizes } = useMemo(
    () => buildInitialPrinterFormState(printer, studioRates),
    [printer, studioRates]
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
  const isDirtyRef = useRef(false);
  isDirtyRef.current = hasUnsavedChanges;

  useEffect(() => {
    if (!isDirtyRef.current) {
      setSizes(initialSizes);
      setRates(initialRates);
      setDraftCustomSizes(customSizes);
    }
  }, [initialSizes, initialRates, customSizes]);

  useEffect(() => {
    onDirtyChange?.(hasUnsavedChanges);
  }, [hasUnsavedChanges, onDirtyChange]);

  const handleToggleSize = (size: PaperSize) => {
    if (sizes.includes(size) && sizes.length <= 1)
      return setNotice({ kind: 'error', text: MIN_SIZE_ERR });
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

  const persistConfiguration = async (closeOnSuccess: boolean): Promise<boolean> => {
    setSaving(true);
    setNotice(null);
    let customSizesSynced = false;
    try {
      await saveFullPrinterConfig(
        studioId,
        printer,
        customSizes,
        draftCustomSizes,
        sizes,
        rates,
        (s) => {
          customSizesSynced = true;
          setDraftCustomSizes(s.customSizes);
          setSizes(s.finalSizes);
          setRates(sanitizeRatesForPrinter(s.finalRates, printer));
        }
      );
      await onConfigSaved?.();
      if (closeOnSuccess) onCloseAfterSave?.();
      return true;
    } catch (err) {
      if (customSizesSynced) void onConfigSaved?.();
      const text = err instanceof Error ? err.message : 'Failed to save configuration.';
      setNotice({ kind: 'error', text });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const persistRef = useRef(persistConfiguration);
  persistRef.current = persistConfiguration;
  useEffect(() => {
    if (!saveTriggerRef) return;
    saveTriggerRef.current = () => persistRef.current(false);
    return () => {
      saveTriggerRef.current = null;
    };
  }, [saveTriggerRef]);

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
