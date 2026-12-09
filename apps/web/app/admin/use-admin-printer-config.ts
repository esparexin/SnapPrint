'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AdminCreatePrinterRequest,
  AdminStudioPrintReportSummary,
  AdminStudioPrintSettingsRequest,
  AdminStudioPrintersResponse,
  AdminUpdatePrinterRequest,
  CreateCustomPaperSizeRequest,
  OrderRecord,
  PrintJobRecord,
} from '@snapprint/contracts';
import * as api from '../../src/platform-admin-printer-client';

export function useAdminPrinterConfig(studioId: string | null) {
  const [data, setData] = useState<AdminStudioPrintersResponse | null>(null);
  const [report, setReport] = useState<AdminStudioPrintReportSummary | null>(null);
  const [orders, setOrders] = useState<{ items: OrderRecord[]; total: number }>({
    items: [],
    total: 0,
  });
  const [jobs, setJobs] = useState<{ items: PrintJobRecord[]; total: number }>({
    items: [],
    total: 0,
  });
  const [selectedPrinterId, setSelectedPrinterId] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadStudio = useCallback(async () => {
    if (!studioId) return;
    setLoading(true);
    setError(null);
    try {
      const [printersRes, reportRes, ordersRes, jobsRes] = await Promise.all([
        api.getAdminStudioPrinters(studioId),
        api.getAdminStudioReportSummary(studioId),
        api.listAdminStudioOrders(studioId, { limit: 10, skip: 0 }),
        api.listAdminStudioPrintJobs(studioId, { limit: 10, skip: 0 }),
      ]);
      setData(printersRes);
      setReport(reportRes);
      setOrders({ items: ordersRes.orders, total: ordersRes.total });
      setJobs({ items: jobsRes.jobs, total: jobsRes.total });
      setSelectedPrinterId((prev) =>
        printersRes.printers.some((p) => p.id === prev) ? prev : printersRes.printers[0]?.id || ''
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load studio printer configuration');
    } finally {
      setLoading(false);
    }
  }, [studioId]);

  useEffect(() => {
    loadStudio();
  }, [loadStudio]);

  const runMutation = async (fn: () => Promise<void>, successMessage: string): Promise<boolean> => {
    if (!studioId) return false;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await fn();
      await loadStudio();
      setNotice(successMessage);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operation failed');
      return false;
    } finally {
      setSaving(false);
    }
  };

  return {
    data,
    report,
    orders,
    jobs,
    selectedPrinterId,
    setSelectedPrinterId,
    loading,
    saving,
    error,
    notice,
    clearMessages: () => {
      setError(null);
      setNotice(null);
    },
    reload: loadStudio,
    createPrinter: (p: AdminCreatePrinterRequest) =>
      runMutation(async () => {
        const res = await api.adminCreatePrinter(studioId!, p);
        setSelectedPrinterId(res.printer.id);
      }, `Printer "${p.name}" added to studio.`).then(() => {}),
    updatePrinter: (printerId: string, patch: AdminUpdatePrinterRequest) =>
      runMutation(
        () => api.adminUpdatePrinter(studioId!, printerId, patch).then(() => {}),
        'Printer configuration and pricing saved.'
      ),
    deletePrinter: (printerId: string) =>
      runMutation(
        () => api.adminDeletePrinter(studioId!, printerId).then(() => {}),
        'Printer removed from studio fleet.'
      ).then(() => {}),
    createCustomSize: (
      printerId: string,
      payload: Omit<CreateCustomPaperSizeRequest, 'printerId'>
    ) =>
      runMutation(
        () => api.adminCreateCustomPaperSize(studioId!, printerId, payload).then(() => {}),
        `Custom size "${payload.name}" added.`
      ).then(() => {}),
    toggleCustomSize: (sizeId: string, isEnabled: boolean) =>
      runMutation(
        () => api.adminUpdateCustomPaperSize(studioId!, sizeId, { isEnabled }).then(() => {}),
        `Custom paper size ${isEnabled ? 'enabled' : 'disabled'}.`
      ).then(() => {}),
    deleteCustomSize: (sizeId: string) =>
      runMutation(
        () => api.adminDeleteCustomPaperSize(studioId!, sizeId).then(() => {}),
        'Custom paper size deleted.'
      ).then(() => {}),
    updatePrintSettings: (patch: AdminStudioPrintSettingsRequest) =>
      runMutation(
        () => api.adminUpdateStudioPrintSettings(studioId!, patch).then(() => {}),
        'Studio print settings updated.'
      ).then(() => {}),
    loadOrdersPage: async (skip: number, status?: string) => {
      if (!studioId) return;
      const res = await api.listAdminStudioOrders(studioId, { limit: 10, skip, status });
      setOrders({ items: res.orders, total: res.total });
    },
    loadJobsPage: async (skip: number, printerId?: string) => {
      if (!studioId) return;
      const res = await api.listAdminStudioPrintJobs(studioId, { limit: 10, skip, printerId });
      setJobs({ items: res.jobs, total: res.total });
    },
  };
}
