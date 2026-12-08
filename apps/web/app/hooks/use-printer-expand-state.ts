'use client';

import { useCallback, useRef, useState } from 'react';
import { PrinterPrintMode } from '@snapprint/contracts';

export type PendingPrinterAction =
  | { type: 'collapse' }
  | { type: 'printer'; printerId: string; nextPrintMode?: PrinterPrintMode }
  | { type: 'navigate'; run: () => void };

interface UsePrinterExpandStateOptions {
  initialExpandedId?: string | null;
}

export function usePrinterExpandState({
  initialExpandedId = null,
}: UsePrinterExpandStateOptions = {}) {
  const [expandedPrinterId, setExpandedPrinterId] = useState<string | null>(initialExpandedId);
  const [draftPrintMode, setDraftPrintMode] = useState<PrinterPrintMode | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingPrinterAction | null>(null);
  const [savingSwitch, setSavingSwitch] = useState(false);
  const [switchError, setSwitchError] = useState<string | null>(null);
  const saveTriggerRef = useRef<(() => Promise<boolean>) | null>(null);

  const applyPendingAction = useCallback((action: PendingPrinterAction) => {
    setHasUnsavedChanges(false);
    setSwitchError(null);
    setPendingAction(null);
    if (action.type === 'collapse') {
      setExpandedPrinterId(null);
      setDraftPrintMode(null);
    } else if (action.type === 'printer') {
      setExpandedPrinterId(action.printerId);
      setDraftPrintMode(action.nextPrintMode ?? null);
    } else {
      setExpandedPrinterId(null);
      setDraftPrintMode(null);
      action.run();
    }
  }, []);

  const requestSelectPrinter = useCallback(
    (printerId: string) => {
      if (expandedPrinterId === printerId) {
        if (hasUnsavedChanges) {
          setSwitchError(null);
          setPendingAction({ type: 'collapse' });
        } else {
          setExpandedPrinterId(null);
          setDraftPrintMode(null);
        }
        return;
      }

      if (expandedPrinterId && hasUnsavedChanges) {
        setSwitchError(null);
        setPendingAction({ type: 'printer', printerId });
        return;
      }

      setHasUnsavedChanges(false);
      setDraftPrintMode(null);
      setExpandedPrinterId(printerId);
    },
    [expandedPrinterId, hasUnsavedChanges]
  );

  const requestChangePrintMode = useCallback(
    (printerId: string, nextPrintMode: PrinterPrintMode) => {
      if (expandedPrinterId === printerId) {
        setDraftPrintMode(nextPrintMode);
        return;
      }
      if (expandedPrinterId && hasUnsavedChanges) {
        setSwitchError(null);
        setPendingAction({ type: 'printer', printerId, nextPrintMode });
        return;
      }
      setHasUnsavedChanges(false);
      setExpandedPrinterId(printerId);
      setDraftPrintMode(nextPrintMode);
    },
    [expandedPrinterId, hasUnsavedChanges]
  );

  const guardNavigation = useCallback(
    (run: () => void) => {
      if (expandedPrinterId && hasUnsavedChanges) {
        setSwitchError(null);
        setPendingAction({ type: 'navigate', run });
        return;
      }
      run();
    },
    [expandedPrinterId, hasUnsavedChanges]
  );

  const handleSaveAndProceed = useCallback(async () => {
    if (!pendingAction) return;
    setSavingSwitch(true);
    setSwitchError(null);
    try {
      const ok = saveTriggerRef.current ? await saveTriggerRef.current() : true;
      if (ok) {
        applyPendingAction(pendingAction);
      } else {
        setSwitchError('Could not save changes. Please review the form and try again.');
      }
    } finally {
      setSavingSwitch(false);
    }
  }, [pendingAction, applyPendingAction]);

  const handleDiscardAndProceed = useCallback(() => {
    if (!pendingAction) return;
    applyPendingAction(pendingAction);
  }, [pendingAction, applyPendingAction]);

  const handleCancelSwitch = useCallback(() => {
    setPendingAction(null);
    setSwitchError(null);
  }, []);

  const closeAfterSave = useCallback(() => {
    setExpandedPrinterId(null);
    setDraftPrintMode(null);
    setHasUnsavedChanges(false);
  }, []);

  return {
    expandedPrinterId,
    draftPrintMode,
    hasUnsavedChanges,
    setHasUnsavedChanges,
    pendingAction,
    savingSwitch,
    switchError,
    saveTriggerRef,
    requestSelectPrinter,
    requestChangePrintMode,
    guardNavigation,
    handleSaveAndProceed,
    handleDiscardAndProceed,
    handleCancelSwitch,
    closeAfterSave,
  };
}
