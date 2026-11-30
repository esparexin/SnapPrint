'use client';

import { useEffect, useRef, useState } from 'react';
import {
  CustomPaperSize,
  PrinterRole,
  StandardPaperSizeDefinition,
  Studio,
} from '@snapprint/contracts';
import {
  AgentDevice,
  deleteStudioPrinter,
  fetchStudioDevices,
  fetchStudioPrinters,
  StudioFleetAllowance,
  StudioPrinter,
  updatePrinterRole,
} from '../../src/printer-client';
import { deleteAgentDevice, fetchStudioPaperSizes } from '../../src/printer-capability-client';
import { fetchStudio } from '../../src/workspace-client';

export function usePrinterFleetData(studioId: string) {
  const [printers, setPrinters] = useState<StudioPrinter[]>([]);
  const [devices, setDevices] = useState<AgentDevice[]>([]);
  const [standardSizes, setStandardSizes] = useState<StandardPaperSizeDefinition[]>([]);
  const [customSizes, setCustomSizes] = useState<CustomPaperSize[]>([]);
  const [enabledSizes, setEnabledSizes] = useState<string[]>(['A4']);
  const [allowance, setAllowance] = useState<StudioFleetAllowance | null>(null);
  const [studio, setStudio] = useState<Studio | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const loadAll = async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const fetchWithSignal: typeof fetch = (input, init) =>
      fetch(input, { ...init, signal: controller.signal });

    try {
      const [pData, dData, sData, studioData] = await Promise.all([
        fetchStudioPrinters(studioId, fetchWithSignal),
        fetchStudioDevices(studioId, fetchWithSignal),
        fetchStudioPaperSizes(studioId, undefined, fetchWithSignal).catch(() => ({
          standard: [],
          custom: [],
          enabledSizes: [],
        })),
        fetchStudio(studioId, fetchWithSignal).catch(() => null),
      ]);
      if (controller.signal.aborted) return;
      setPrinters(pData.printers);
      setAllowance(pData.allowance ?? null);
      setDevices(dData.devices);
      setStandardSizes(sData.standard || []);
      setCustomSizes(sData.custom || []);
      setEnabledSizes(sData.enabledSizes || ['A4']);
      setStudio(studioData?.studio ?? null);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      if (!controller.signal.aborted) {
        setError(err instanceof Error ? err.message : 'Failed to load printers');
      }
    } finally {
      if (!controller.signal.aborted && !silent) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    loadAll(false);
    return () => {
      abortRef.current?.abort();
    };
  }, [studioId]);

  const handleRoleChange = async (printerId: string, role: PrinterRole) => {
    setUpdatingId(printerId);
    setError(null);
    try {
      await updatePrinterRole(studioId, printerId, role);
      await loadAll(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update printer role');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDeletePrinter = async (printerId: string) => {
    setUpdatingId(printerId);
    setError(null);
    try {
      await deleteStudioPrinter(studioId, printerId);
      await loadAll(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove printer');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDeleteDevice = async (deviceId: string) => {
    setUpdatingId(deviceId);
    setError(null);
    try {
      await deleteAgentDevice(studioId, deviceId);
      await loadAll(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete workstation');
    } finally {
      setUpdatingId(null);
    }
  };

  return {
    printers,
    devices,
    standardSizes,
    customSizes,
    enabledSizes,
    allowance,
    studio,
    loading,
    error,
    updatingId,
    loadAll,
    handleRoleChange,
    handleDeletePrinter,
    handleDeleteDevice,
  };
}
