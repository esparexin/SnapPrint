'use client';

import { useCallback, useState } from 'react';
import { PrinterPrintMode } from '@snapprint/contracts';
import { useUnsavedChangesGuard } from './use-unsaved-changes-guard';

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
  const [pendingAction, setPendingAction] = useState<PendingPrinterAction | null>(null);

  const guard = useUnsavedChangesGuard();

  const runSwitch = useCallback((action: PendingPrinterAction) => {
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

  const queueAction = useCallback(
    (action: PendingPrinterAction) => {
      setPendingAction(action);
      guard.requestAction({
        type: action.type,
        run: () => runSwitch(action),
      });
    },
    [guard.requestAction, runSwitch]
  );

  const requestSelectPrinter = useCallback(
    (printerId: string) => {
      if (expandedPrinterId === printerId) {
        if (guard.hasUnsavedChanges) queueAction({ type: 'collapse' });
        else {
          setExpandedPrinterId(null);
          setDraftPrintMode(null);
        }
        return;
      }

      if (expandedPrinterId && guard.hasUnsavedChanges) {
        queueAction({ type: 'printer', printerId });
        return;
      }

      guard.setHasUnsavedChanges(false);
      setDraftPrintMode(null);
      setExpandedPrinterId(printerId);
    },
    [expandedPrinterId, guard.hasUnsavedChanges, guard.setHasUnsavedChanges, queueAction]
  );

  const requestChangePrintMode = useCallback(
    (printerId: string, nextPrintMode: PrinterPrintMode) => {
      if (expandedPrinterId === printerId) {
        setDraftPrintMode(nextPrintMode);
        return;
      }
      if (expandedPrinterId && guard.hasUnsavedChanges) {
        queueAction({ type: 'printer', printerId, nextPrintMode });
        return;
      }
      guard.setHasUnsavedChanges(false);
      setExpandedPrinterId(printerId);
      setDraftPrintMode(nextPrintMode);
    },
    [expandedPrinterId, guard.hasUnsavedChanges, guard.setHasUnsavedChanges, queueAction]
  );

  const guardNavigation = useCallback(
    (run: () => void) => {
      if (expandedPrinterId && guard.hasUnsavedChanges) {
        queueAction({ type: 'navigate', run });
        return;
      }
      run();
    },
    [expandedPrinterId, guard.hasUnsavedChanges, queueAction]
  );

  const handleCancelSwitch = useCallback(() => {
    setPendingAction(null);
    guard.handleContinueEditing();
  }, [guard.handleContinueEditing]);

  const closeAfterSave = useCallback(() => {
    setExpandedPrinterId(null);
    setDraftPrintMode(null);
    guard.setHasUnsavedChanges(false);
  }, [guard.setHasUnsavedChanges]);

  return {
    expandedPrinterId,
    draftPrintMode,
    hasUnsavedChanges: guard.hasUnsavedChanges,
    setHasUnsavedChanges: guard.setHasUnsavedChanges,
    pendingAction: guard.pendingAction ? pendingAction : null,
    savingSwitch: guard.saving,
    switchError: guard.error,
    saveTriggerRef: guard.saveTriggerRef,
    requestSelectPrinter,
    requestChangePrintMode,
    guardNavigation,
    handleSaveAndProceed: guard.handleSaveAndProceed,
    handleDiscardAndProceed: guard.handleDiscardAndProceed,
    handleCancelSwitch,
    closeAfterSave,
  };
}
