'use client';

import { useEffect, useRef, useState } from 'react';
import { PrinterRole, Studio } from '@snapprint/contracts';
import { deleteStudioPrinter, updatePrinterRole } from '../../src/printer-client';
import { deleteAgentDevice, updatePrinterConfiguration } from '../../src/printer-capability-client';
import {
  FleetSnapshot,
  getCachedFleetSnapshot,
  loadFleetSnapshot,
} from '../../src/printer-fleet-bundle';

export function usePrinterFleetData(studioId: string, initialStudio?: Studio | null) {
  const cached = getCachedFleetSnapshot(studioId);
  const [snap, setSnap] = useState<FleetSnapshot>(
    cached ?? {
      printers: [],
      devices: [],
      standardSizes: [],
      customSizes: [],
      enabledSizes: ['A4'],
      allowance: null,
      studio: initialStudio ?? null,
      adminManagedConfig: Boolean(initialStudio?.settings?.adminManagedConfig),
    }
  );
  const [loading, setLoading] = useState(!cached);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const requestIdRef = useRef(0);

  useEffect(() => {
    if (initialStudio) setSnap((prev) => ({ ...prev, studio: initialStudio }));
  }, [initialStudio]);

  const loadAll = async (silent = false, forceFresh = !silent) => {
    if (!silent) setLoading(true);
    setError(null);
    const reqId = ++requestIdRef.current;

    try {
      const next = await loadFleetSnapshot(studioId, {
        forceFresh,
        initialStudio,
        fallbackStudio: snap.studio,
      });
      if (mountedRef.current && reqId === requestIdRef.current) setSnap(next);
    } catch (err) {
      if (mountedRef.current && reqId === requestIdRef.current) {
        setError(err instanceof Error ? err.message : 'Failed to load printers');
      }
    } finally {
      if (mountedRef.current && reqId === requestIdRef.current && !silent) setLoading(false);
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    loadAll(Boolean(getCachedFleetSnapshot(studioId)), false);
    return () => {
      mountedRef.current = false;
    };
  }, [studioId]);

  const runMutation = async (id: string, fn: () => Promise<unknown>, fallbackMsg: string) => {
    setUpdatingId(id);
    setError(null);
    try {
      await fn();
      await loadAll(true, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : fallbackMsg);
    } finally {
      setUpdatingId(null);
    }
  };

  return {
    ...snap,
    loading,
    error,
    updatingId,
    loadAll: (silent = false) => loadAll(silent, true),
    handleRoleChange: (printerId: string, role: PrinterRole) =>
      runMutation(
        printerId,
        () => updatePrinterRole(studioId, printerId, role),
        'Failed to update printer role'
      ),
    handleStatusChange: (printerId: string, value: PrinterRole | 'deactivated') =>
      runMutation(
        printerId,
        () =>
          updatePrinterConfiguration(
            studioId,
            printerId,
            value === 'deactivated' ? { isEnabled: false } : { isEnabled: true, role: value }
          ),
        'Failed to update printer status'
      ),
    handleDeletePrinter: (printerId: string) =>
      runMutation(
        printerId,
        () => deleteStudioPrinter(studioId, printerId),
        'Failed to remove printer'
      ),
    handleDeleteDevice: (deviceId: string) =>
      runMutation(
        deviceId,
        () => deleteAgentDevice(studioId, deviceId),
        'Failed to delete workstation'
      ),
  };
}
