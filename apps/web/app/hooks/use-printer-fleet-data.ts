'use client';

import { useState } from 'react';
import { PrinterPrintMode, PrinterRole, Studio } from '@snapprint/contracts';
import { operatorRequestKey, STUDIO_RECONCILE_MS } from '../../src/operator-requests';
import { deleteStudioPrinter } from '../../src/printer-client';
import {
  deleteAgentDevice,
  fetchStudioPaperSizes,
  updatePrinterConfiguration,
} from '../../src/printer-capability-client';
import { studioFleetRequest } from '../../src/studio-fleet-store';
import { fetchStudio } from '../../src/workspace-client';
import { useServerRequest } from './use-server-request';

export interface PrinterConfigPatch {
  isEnabled?: boolean;
  role?: PrinterRole;
  printMode?: PrinterPrintMode;
}

export function usePrinterFleetData(studioId: string, initialStudio?: Studio | null) {
  const fleetRequest = studioFleetRequest(studioId);
  const fleet = useServerRequest(fleetRequest.key, fleetRequest.load, fleetRequest.policy);
  const sizes = useServerRequest(
    operatorRequestKey(studioId, 'paper-sizes', ''),
    (signal) => fetchStudioPaperSizes(studioId, undefined, fetch, signal),
    { staleMs: STUDIO_RECONCILE_MS }
  );
  const studio = useServerRequest(
    initialStudio ? null : operatorRequestKey(studioId, 'studio'),
    (signal) => fetchStudio(studioId, undefined, signal),
    { staleMs: STUDIO_RECONCILE_MS }
  );
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadAll = async () => {
    setError(null);
    try {
      await Promise.all([
        fleet.refresh(),
        sizes.refresh().catch(() => {}),
        ...(initialStudio ? [] : [studio.refresh().catch(() => {})]),
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load printers');
    }
  };

  const refreshAfterSave = async () => {
    setError(null);
    try {
      await fleet.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load printers');
    }
  };

  const runMutation = async (id: string, fn: () => Promise<unknown>, fallbackMsg: string) => {
    setUpdatingId(id);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : fallbackMsg);
    } finally {
      setUpdatingId(null);
    }
  };

  return {
    printers: fleet.data?.printers ?? [],
    devices: fleet.data?.devices ?? [],
    standardSizes: sizes.data?.standard ?? [],
    customSizes: sizes.data?.custom ?? [],
    enabledSizes: sizes.data?.enabledSizes ?? ['A4'],
    allowance: fleet.data?.allowance ?? null,
    studio: initialStudio ?? studio.data?.studio ?? null,
    loading: fleet.loading || sizes.loading,
    refreshing: fleet.fetching || sizes.fetching,
    error: error ?? (fleet.error instanceof Error ? fleet.error.message : null),
    updatingId,
    loadAll,
    refreshAfterSave,
    handleConfigPatch: (printerId: string, patch: PrinterConfigPatch) =>
      runMutation(
        printerId,
        () => updatePrinterConfiguration(studioId, printerId, patch),
        'Failed to update printer configuration'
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
