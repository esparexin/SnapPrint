'use client';

import { MutableRefObject, useCallback, useEffect, useRef, useState } from 'react';
import {
  type NavGuardFn,
  useRegisterNavGuard,
  useUnsavedChangesGuard,
} from '../hooks/use-unsaved-changes-guard';
import type { AdminPrinterFormHandle } from './admin-printer-config-panel';

export function useAdminPrinterDirtyGuard(
  studioId: string | null,
  navGuardRef?: MutableRefObject<NavGuardFn | null>
) {
  const [dirtyPrinterIds, setDirtyPrinterIds] = useState<Set<string>>(() => new Set());
  const handlesRef = useRef(new Map<string, AdminPrinterFormHandle>());
  const localGuardRef = useRef<NavGuardFn | null>(null);

  const guard = useUnsavedChangesGuard({
    isDirty: dirtyPrinterIds.size > 0,
    onDiscard: () => {
      for (const id of dirtyPrinterIds) handlesRef.current.get(id)?.reset();
      setDirtyPrinterIds(new Set());
    },
    saveTrigger: async () => {
      for (const id of dirtyPrinterIds) {
        const handle = handlesRef.current.get(id);
        if (handle?.isDirty() && !(await handle.persist())) return false;
      }
      return true;
    },
  });
  useRegisterNavGuard(navGuardRef || localGuardRef, guard.guardNavigation);

  useEffect(() => {
    setDirtyPrinterIds(new Set());
    handlesRef.current.clear();
  }, [studioId]);

  const registerFormHandle = useCallback(
    (printerId: string, handle: AdminPrinterFormHandle | null) => {
      if (handle) handlesRef.current.set(printerId, handle);
      else handlesRef.current.delete(printerId);
    },
    []
  );
  const handleDirtyChange = useCallback((printerId: string, dirty: boolean) => {
    setDirtyPrinterIds((prev) => {
      if (prev.has(printerId) === dirty) return prev;
      const next = new Set(prev);
      if (dirty) next.add(printerId);
      else next.delete(printerId);
      return next;
    });
  }, []);

  const [expandedByStudio, setExpandedByStudio] = useState<Record<string, string[]>>({});
  const getExpandedIds = useCallback(
    (printers: readonly { id: string }[]) =>
      studioId && studioId in expandedByStudio
        ? expandedByStudio[studioId]
        : printers[0]
          ? [printers[0].id]
          : [],
    [studioId, expandedByStudio]
  );
  const setStudioExpanded = useCallback(
    (ids: string[]) => studioId && setExpandedByStudio((p) => ({ ...p, [studioId]: ids })),
    [studioId]
  );

  return {
    dirtyPrinterIds,
    registerFormHandle,
    handleDirtyChange,
    guardNavigation: guard.guardNavigation,
    modalProps: guard.modalProps,
    getExpandedIds,
    setStudioExpanded,
  };
}
