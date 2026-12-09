'use client';

import { MutableRefObject, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useBeforeUnloadWarning } from './use-before-unload-warning';

export type NavGuardFn = (run: () => void) => void;
export type SaveTriggerFn = () => Promise<boolean>;

export interface PendingUnsavedAction<T = void> {
  type?: string;
  message?: string;
  payload?: T;
  run: () => void;
}

export interface UseUnsavedChangesGuardOptions {
  isDirty?: boolean;
  enableBeforeUnload?: boolean;
  onDiscard?: () => void;
  saveTrigger?: SaveTriggerFn;
  defaultErrorMessage?: string;
}

const DEFAULT_SAVE_ERROR = 'Could not save changes. Please review the form and try again.';

export function useUnsavedChangesGuard<T = void>({
  isDirty: externalDirty,
  enableBeforeUnload = true,
  onDiscard,
  saveTrigger,
  defaultErrorMessage = DEFAULT_SAVE_ERROR,
}: UseUnsavedChangesGuardOptions = {}) {
  const [internalDirty, setInternalDirty] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingUnsavedAction<T> | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saveTriggerRef = useRef<SaveTriggerFn | null>(saveTrigger ?? null);
  if (saveTrigger !== undefined) saveTriggerRef.current = saveTrigger;
  const savingRef = useRef(false);

  const hasUnsavedChanges = externalDirty ?? internalDirty;
  const isDirtyRef = useRef(hasUnsavedChanges);
  isDirtyRef.current = hasUnsavedChanges;

  useBeforeUnloadWarning(enableBeforeUnload && hasUnsavedChanges);

  const requestAction = useCallback((action: PendingUnsavedAction<T>) => {
    if (savingRef.current) return;
    if (!isDirtyRef.current) return action.run();
    setError(null);
    setPendingAction(action);
  }, []);

  const guardNavigation = useCallback(
    (run: () => void, opts?: { message?: string; type?: string; payload?: T }) =>
      requestAction({ run, ...opts }),
    [requestAction]
  );

  const handleSaveAndProceed = useCallback(async () => {
    if (!pendingAction || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      const ok = saveTriggerRef.current ? await saveTriggerRef.current() : true;
      if (!ok) return setError(defaultErrorMessage);
      const nextRun = pendingAction.run;
      isDirtyRef.current = false;
      setInternalDirty(false);
      setError(null);
      setPendingAction(null);
      nextRun();
    } catch (err) {
      setError(err instanceof Error ? err.message : defaultErrorMessage);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, [pendingAction, defaultErrorMessage]);

  const handleDiscardAndProceed = useCallback(() => {
    if (!pendingAction || savingRef.current) return;
    const nextRun = pendingAction.run;
    isDirtyRef.current = false;
    setInternalDirty(false);
    setError(null);
    setPendingAction(null);
    onDiscard?.();
    nextRun();
  }, [pendingAction, onDiscard]);

  const handleContinueEditing = useCallback(() => {
    if (!savingRef.current) {
      setPendingAction(null);
      setError(null);
    }
  }, []);

  const modalProps = useMemo(
    () => ({
      isOpen: pendingAction !== null,
      saving,
      error,
      onSaveAndProceed: handleSaveAndProceed,
      onDiscardAndProceed: handleDiscardAndProceed,
      onContinueEditing: handleContinueEditing,
    }),
    [
      pendingAction,
      saving,
      error,
      handleSaveAndProceed,
      handleDiscardAndProceed,
      handleContinueEditing,
    ]
  );

  return {
    hasUnsavedChanges,
    setHasUnsavedChanges: setInternalDirty,
    pendingAction,
    saving,
    error,
    saveTriggerRef,
    requestAction,
    guardNavigation,
    handleSaveAndProceed,
    handleDiscardAndProceed,
    handleContinueEditing,
    modalProps,
  };
}

export function useRegisterNavGuard(
  navGuardRef: MutableRefObject<NavGuardFn | null> | undefined,
  guardFn: NavGuardFn
): void {
  useEffect(() => {
    if (!navGuardRef) return;
    navGuardRef.current = guardFn;
    return () => {
      if (navGuardRef.current === guardFn) navGuardRef.current = null;
    };
  }, [navGuardRef, guardFn]);
}
