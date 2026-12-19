'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { PaperSize, Studio, StudioPrintRatesContract } from '@snapprint/contracts';
import { DEFAULT_DOCUMENT_PRINT_RATES } from '@snapprint/domain';
import { clearPaperSizesCache } from '../../src/printer-capability-client';
import {
  computeClearedFirstPrintPrices,
  isPrinterFormDirty,
  validatePrintRatesBeforeSave,
} from '../../src/printer-config-form-helpers';
import { buildFallbackServerSignature } from '../../src/printer-custom-size-sync';
import { updateStudioProfile } from '../../src/studio-client';
import { updateStudioSettings, WorkspaceApiError } from '../../src/workspace-client';
import { useAutoDismiss } from './use-auto-dismiss';

export function useStudioDefaultRatesForm({
  studioId,
  studio,
  enabledSizes,
  onSaved,
}: {
  studioId: string;
  studio: Studio;
  enabledSizes?: string[];
  onSaved?: () => void;
}) {
  const initialRates = useMemo<StudioPrintRatesContract>(
    () => studio.settings?.printRates || DEFAULT_DOCUMENT_PRINT_RATES,
    [studio.settings?.printRates]
  );
  const initialSizes = useMemo<PaperSize[]>(
    () =>
      enabledSizes && enabledSizes.length > 0
        ? enabledSizes.filter((s): s is PaperSize => !s.startsWith('cps_'))
        : ['A4'],
    [enabledSizes]
  );

  const [rates, setRates] = useState<StudioPrintRatesContract>(initialRates);
  const [fallbackSizes, setFallbackSizes] = useState<PaperSize[]>(initialSizes);
  const [selectedRateSize, setSelectedRateSize] = useState<PaperSize>(initialSizes[0] ?? 'A4');
  const activeRateSize: PaperSize = fallbackSizes.includes(selectedRateSize)
    ? selectedRateSize
    : (fallbackSizes[0] ?? 'A4');
  const [saving, setSaving] = useState(false);
  const [rateInputError, setRateInputError] = useState<string | null>(null);
  const [rateResetKey, setRateResetKey] = useState(0);
  const [notice, setNotice] = useState<{ kind: 'error' | 'saved'; text: string } | null>(null);

  const hasUnsavedChanges = useMemo(
    () =>
      Boolean(rateInputError) ||
      isPrinterFormDirty(fallbackSizes, initialSizes, rates, initialRates, [], []),
    [rateInputError, fallbackSizes, initialSizes, rates, initialRates]
  );
  const isDirtyRef = useRef(false);
  isDirtyRef.current = hasUnsavedChanges;

  useAutoDismiss(notice?.kind === 'saved' ? notice : null, () => setNotice(null));

  const serverSignature = useMemo(
    () => buildFallbackServerSignature(initialSizes, initialRates),
    [initialSizes, initialRates]
  );
  const appliedSignatureRef = useRef(serverSignature);
  useEffect(() => {
    if (appliedSignatureRef.current === serverSignature) return;
    appliedSignatureRef.current = serverSignature;
    if (!isDirtyRef.current) {
      setRates(initialRates);
      setFallbackSizes(initialSizes);
      setRateResetKey((k) => k + 1);
    }
  }, [serverSignature, initialRates, initialSizes]);

  const handleToggleSize = (size: PaperSize) => {
    if (fallbackSizes.includes(size) && fallbackSizes.length <= 1) {
      setNotice({ kind: 'error', text: 'At least one paper size must remain enabled.' });
      return;
    }
    const wasSelected = fallbackSizes.includes(size);
    setNotice(null);
    setFallbackSizes((prev) => (wasSelected ? prev.filter((s) => s !== size) : [...prev, size]));
    if (!wasSelected) setSelectedRateSize(size);
  };

  const resetDraft = () => {
    setRates(initialRates);
    setFallbackSizes(initialSizes);
    setRateInputError(null);
    setRateResetKey((k) => k + 1);
    setNotice(null);
  };

  const persistFallback = async (): Promise<boolean> => {
    const validationErr = rateInputError || validatePrintRatesBeforeSave(rates);
    if (validationErr) {
      setNotice({ kind: 'error', text: validationErr });
      return false;
    }
    setSaving(true);
    setNotice(null);
    const clearFirstPrintPrices = computeClearedFirstPrintPrices(
      studio.settings?.printRates,
      rates
    );
    try {
      await Promise.all([
        updateStudioProfile(studioId, { capabilities: { supportedPaperSizes: fallbackSizes } }),
        updateStudioSettings(studioId, {
          printRates: rates,
          ...(clearFirstPrintPrices.length > 0 ? { clearFirstPrintPrices } : {}),
        }),
      ]);
      clearPaperSizesCache(studioId);
      setNotice({ kind: 'saved', text: 'Studio fallback paper sizes & print rates saved.' });
      onSaved?.();
      return true;
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof WorkspaceApiError ? err.message : 'Failed to save fallback settings.',
      });
      return false;
    } finally {
      setSaving(false);
    }
  };

  return {
    rates,
    setRates,
    fallbackSizes,
    activeRateSize,
    setSelectedRateSize,
    saving,
    notice,
    rateResetKey,
    setRateInputError,
    hasUnsavedChanges,
    handleToggleSize,
    resetDraft,
    persistFallback,
  };
}
