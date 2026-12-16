'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AdminPrinterConfigItem,
  AdminUpdatePrinterRequest,
  PaperSize,
  StudioPrintRatesContract,
} from '@snapprint/contracts';
import {
  isPrinterFormDirty,
  validatePrintRatesBeforeSave,
} from '../../src/printer-config-form-helpers';
import {
  AdminPrinterCapsState,
  buildAdminUpdatePayload,
  buildInitialAdminRates,
  buildInitialPrinterCaps,
  isAdminCapsDirty,
  sameSortedSizes,
} from './admin-printer-selects';

export function useAdminPrinterConfigForm({
  printer,
  studioDefaultRates,
  onSave,
}: {
  printer: AdminPrinterConfigItem;
  studioDefaultRates?: StudioPrintRatesContract;
  onSave: (printerId: string, patch: AdminUpdatePrinterRequest) => Promise<boolean | void>;
}) {
  const initialCaps = useMemo(() => buildInitialPrinterCaps(printer), [printer]);
  const initialSizes = useMemo(
    () => [...printer.supportedPaperSizes],
    [printer.supportedPaperSizes]
  );
  const initialDuplex = useMemo(
    () => [...printer.supportedDuplexSizes],
    [printer.supportedDuplexSizes]
  );
  const initialRates = useMemo(
    () => buildInitialAdminRates(printer, studioDefaultRates),
    [printer, studioDefaultRates]
  );

  const [caps, setCaps] = useState<AdminPrinterCapsState>(initialCaps);
  const [sizes, setSizes] = useState<PaperSize[]>(initialSizes);
  const [duplexSizes, setDuplexSizes] = useState<PaperSize[]>(initialDuplex);
  const [rates, setRates] = useState<StudioPrintRatesContract>(initialRates);
  const [localError, setLocalError] = useState<string | null>(null);
  const [rateInputError, setRateInputError] = useState<string | null>(null);
  const [rateResetKey, setRateResetKey] = useState(0);

  const hasUnsavedChanges = useMemo(
    () =>
      Boolean(rateInputError) ||
      isAdminCapsDirty(caps, initialCaps) ||
      !sameSortedSizes(duplexSizes, initialDuplex) ||
      isPrinterFormDirty(sizes, initialSizes, rates, initialRates, [], []),
    [
      caps,
      initialCaps,
      rateInputError,
      duplexSizes,
      initialDuplex,
      sizes,
      initialSizes,
      rates,
      initialRates,
    ]
  );

  const isDirtyRef = useRef(false);
  isDirtyRef.current = hasUnsavedChanges;

  useEffect(() => {
    if (!isDirtyRef.current) {
      setCaps(initialCaps);
      setSizes(initialSizes);
      setDuplexSizes(initialDuplex);
      setRates(initialRates);
      setRateResetKey((k) => k + 1);
    } else {
      const validCustomIds = new Set(printer.customPaperSizes.map((c) => c.id));
      const prune = (list: PaperSize[]) =>
        list.filter((s) => !s.startsWith('cps_') || validCustomIds.has(s));
      setSizes((prev) => {
        const next = prune(prev);
        return next.length > 0 ? next : ['A4'];
      });
      setDuplexSizes((prev) => prune(prev));
    }
  }, [initialCaps, initialSizes, initialDuplex, initialRates, printer.customPaperSizes]);

  const resetDraft = () => {
    setCaps(initialCaps);
    setSizes(initialSizes);
    setDuplexSizes(initialDuplex);
    setRates(initialRates);
    setRateInputError(null);
    setRateResetKey((k) => k + 1);
    setLocalError(null);
  };

  const toggleSize = (size: PaperSize) => {
    setLocalError(null);
    if (!sizes.includes(size)) return setSizes([...sizes, size]);
    if (sizes.length <= 1) return setLocalError('At least one paper size must remain enabled.');
    setSizes(sizes.filter((s) => s !== size));
    setDuplexSizes(duplexSizes.filter((s) => s !== size));
  };

  const toggleDuplex = (s: PaperSize) =>
    setDuplexSizes((p) => (p.includes(s) ? p.filter((x) => x !== s) : [...p, s]));

  const persist = async (): Promise<boolean> => {
    setLocalError(null);
    const patch = buildAdminUpdatePayload(caps, sizes, duplexSizes, rates);
    const err =
      sizes.length === 0
        ? 'At least one paper size must remain enabled.'
        : rateInputError || validatePrintRatesBeforeSave(patch.printRates ?? rates);
    if (err) {
      setLocalError(err);
      return false;
    }
    return (await onSave(printer.id, patch)) !== false;
  };

  return {
    caps,
    setCaps,
    sizes,
    duplexSizes,
    rates,
    setRates,
    rateResetKey,
    setRateInputError,
    localError,
    hasUnsavedChanges,
    resetDraft,
    toggleSize,
    toggleDuplex,
    persist,
  };
}
