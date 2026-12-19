'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { PaperSize, StudioPrintRatesContract } from '@snapprint/contracts';
import {
  applyCustomSizeDraft,
  buildInitialPrinterFormState,
  buildPrinterFormServerSignature,
  type CustomSizeDraftValues,
  hasPrinterFormChanges,
  type PrinterConfigNotice,
  removeCustomSizeDraft,
  sanitizeRatesForPrinter,
  savePrinterConfigDraft,
  type UsePrinterConfigFormArgs,
} from '../../src/printer-custom-size-sync';
import { useAutoDismiss } from './use-auto-dismiss';

const MIN_SIZE_ERR = 'At least one paper size must remain enabled for this printer.';

export function usePrinterConfigForm(args: UsePrinterConfigFormArgs) {
  const { studioId, printer, customSizes = [], studioRates, draftPrintMode } = args;
  const { onConfigSaved, onDirtyChange, onCloseAfterSave, saveTriggerRef } = args;
  const initial = useMemo(
    () => buildInitialPrinterFormState(printer, studioRates),
    [printer, studioRates]
  );
  const [draft, setDraft] = useState(() => ({
    rates: initial.initialRates,
    sizes: initial.initialSizes,
    customSizes,
  }));
  const [rateInputError, setRateInputError] = useState<string | null>(null);
  const [rateResetKey, setRateResetKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<PrinterConfigNotice>(null);
  useAutoDismiss(notice?.kind === 'saved' ? notice : null, () => setNotice(null));

  const printMode = draftPrintMode ?? initial.initialPrintMode;
  const hasUnsavedChanges = useMemo(
    () => Boolean(rateInputError) || hasPrinterFormChanges(draft, initial, customSizes, printMode),
    [rateInputError, draft, customSizes, printMode, initial]
  );
  const isDirtyRef = useRef(false);
  isDirtyRef.current = hasUnsavedChanges;

  const serverSignature = useMemo(
    () => buildPrinterFormServerSignature(printer.id, initial, customSizes),
    [printer.id, initial, customSizes]
  );
  const appliedSignatureRef = useRef(serverSignature);
  useEffect(() => {
    if (appliedSignatureRef.current === serverSignature) return;
    appliedSignatureRef.current = serverSignature;
    if (!isDirtyRef.current) {
      setDraft({ rates: initial.initialRates, sizes: initial.initialSizes, customSizes });
      setRateResetKey((k) => k + 1);
    }
  }, [serverSignature, initial, customSizes]);
  useEffect(() => onDirtyChange?.(hasUnsavedChanges), [hasUnsavedChanges, onDirtyChange]);

  const handleToggleSize = (size: PaperSize) => {
    if (draft.sizes.includes(size) && draft.sizes.length <= 1) {
      setNotice({ kind: 'error', text: MIN_SIZE_ERR });
      return false;
    }
    setNotice(null);
    setDraft((d) => ({
      ...d,
      sizes: d.sizes.includes(size) ? d.sizes.filter((s) => s !== size) : [...d.sizes, size],
    }));
    return true;
  };

  const handleSaveCustomSize = (values: CustomSizeDraftValues): PaperSize => {
    setNotice(null);
    const next = applyCustomSizeDraft(studioId, printer.id, values, draft.customSizes, draft.sizes);
    setDraft((d) => ({ ...d, customSizes: next.customSizes, sizes: next.sizes }));
    return next.activeSizeId;
  };

  const handleDeleteCustomSize = (id: string) => {
    const next = removeCustomSizeDraft(id, draft.customSizes, draft.sizes, draft.rates);
    if (!next) return setNotice({ kind: 'error', text: MIN_SIZE_ERR });
    setNotice(null);
    setDraft((d) => ({ ...d, ...next }));
  };

  const persistConfiguration = async (closeOnSuccess: boolean): Promise<boolean> => {
    if (rateInputError) {
      setNotice({ kind: 'error', text: rateInputError });
      return false;
    }
    setSaving(true);
    setNotice(null);
    let customSizesSynced = false;
    try {
      await savePrinterConfigDraft({
        studioId,
        printer,
        initialCustom: customSizes,
        draftCustomSizes: draft.customSizes,
        sizes: draft.sizes,
        rates: draft.rates,
        printMode,
        onCustomSizesSynced: (s) => {
          customSizesSynced = true;
          const rates = sanitizeRatesForPrinter(s.finalRates, { ...printer, printMode });
          setDraft({ customSizes: s.customSizes, sizes: s.finalSizes, rates });
        },
      });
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
    return () => void (saveTriggerRef.current = null);
  }, [saveTriggerRef]);

  return {
    printMode,
    rates: draft.rates,
    sizes: draft.sizes,
    draftCustomSizes: draft.customSizes,
    setRates: (rates: StudioPrintRatesContract) => setDraft((d) => ({ ...d, rates })),
    saving,
    notice,
    rateResetKey,
    setRateInputError,
    hasUnsavedChanges,
    handleToggleSize,
    handleSaveCustomSize,
    handleDeleteCustomSize,
    persistConfiguration,
  };
}
