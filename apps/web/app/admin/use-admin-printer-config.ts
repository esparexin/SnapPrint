'use client';

import { useState } from 'react';
import {
  AdminStudioPrintSettingsRequest,
  AdminUpdatePrinterRequest,
  CreateCustomPaperSizeRequest,
} from '@snapprint/contracts';
import { adminRequestKey, ADMIN_STALE_MS } from '../../src/admin-requests';
import { browserRequests } from '../../src/request-store';
import { useServerRequest } from '../hooks/use-server-request';
import * as api from '../../src/platform-admin-printer-client';

export function useAdminPrinterConfig(studioId: string | null) {
  const key = adminRequestKey('printers', studioId ?? '');
  const query = useServerRequest(
    studioId ? key : null,
    (signal) => api.getAdminStudioPrinters(studioId!, fetch, signal),
    { staleMs: ADMIN_STALE_MS }
  );
  const [selectedPrinterId, setSelectedPrinterId] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const runMutation = async (fn: () => Promise<void>, successMessage: string): Promise<boolean> => {
    if (!studioId) return false;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await fn();
      await query.refresh().catch(() => {});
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
    data: query.data ?? null,
    selectedPrinterId,
    setSelectedPrinterId,
    loading: query.loading || query.fetching,
    saving,
    error: error ?? (query.error instanceof Error ? query.error.message : null),
    notice,
    clearMessages: () => {
      setError(null);
      setNotice(null);
    },
    reload: () => {
      setError(null);
      browserRequests.invalidate(key);
    },
    updatePrinter: (printerId: string, patch: AdminUpdatePrinterRequest) =>
      runMutation(
        () => api.adminUpdatePrinter(studioId!, printerId, patch).then(() => {}),
        'Printer configuration and pricing saved.'
      ),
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
  };
}
