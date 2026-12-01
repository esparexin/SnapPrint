import {
  AdminCreatePrinterRequest,
  AdminPrinterConfigItem,
  AdminStudioPrintReportSummary,
  AdminStudioPrintSettingsRequest,
  AdminStudioPrintersResponse,
  AdminUpdatePrinterRequest,
  CreateCustomPaperSizeRequest,
  CustomPaperSize,
  OrderRecord,
  PrintJobRecord,
  StudioSettings,
  UpdateCustomPaperSizeRequest,
} from '@snapprint/contracts';
import { adminRequestJson } from './platform-admin-client.js';

export async function getAdminStudioPrinters(
  studioId: string,
  customFetch: typeof fetch = fetch
): Promise<AdminStudioPrintersResponse> {
  return adminRequestJson<AdminStudioPrintersResponse>(
    `/admin/studios/${encodeURIComponent(studioId)}/printers`,
    { method: 'GET' },
    customFetch
  );
}

export async function adminCreatePrinter(
  studioId: string,
  payload: AdminCreatePrinterRequest,
  customFetch: typeof fetch = fetch
): Promise<{ success: boolean; printer: AdminPrinterConfigItem }> {
  return adminRequestJson(
    `/admin/studios/${encodeURIComponent(studioId)}/printers`,
    { method: 'POST', body: JSON.stringify(payload) },
    customFetch
  );
}

export async function adminUpdatePrinter(
  studioId: string,
  printerId: string,
  payload: AdminUpdatePrinterRequest,
  customFetch: typeof fetch = fetch
): Promise<{ success: boolean; printer: AdminPrinterConfigItem }> {
  return adminRequestJson(
    `/admin/studios/${encodeURIComponent(studioId)}/printers/${encodeURIComponent(printerId)}`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    customFetch
  );
}

export async function adminDeletePrinter(
  studioId: string,
  printerId: string,
  customFetch: typeof fetch = fetch
): Promise<{ success: boolean; printerId: string }> {
  return adminRequestJson(
    `/admin/studios/${encodeURIComponent(studioId)}/printers/${encodeURIComponent(printerId)}`,
    { method: 'DELETE' },
    customFetch
  );
}

export async function adminCreateCustomPaperSize(
  studioId: string,
  printerId: string,
  payload: Omit<CreateCustomPaperSizeRequest, 'printerId'>,
  customFetch: typeof fetch = fetch
): Promise<CustomPaperSize> {
  return adminRequestJson<CustomPaperSize>(
    `/admin/studios/${encodeURIComponent(studioId)}/printers/${encodeURIComponent(printerId)}/paper-sizes`,
    { method: 'POST', body: JSON.stringify(payload) },
    customFetch
  );
}

export async function adminUpdateCustomPaperSize(
  studioId: string,
  sizeId: string,
  payload: UpdateCustomPaperSizeRequest,
  customFetch: typeof fetch = fetch
): Promise<CustomPaperSize> {
  return adminRequestJson<CustomPaperSize>(
    `/admin/studios/${encodeURIComponent(studioId)}/paper-sizes/${encodeURIComponent(sizeId)}`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    customFetch
  );
}

export async function adminDeleteCustomPaperSize(
  studioId: string,
  sizeId: string,
  customFetch: typeof fetch = fetch
): Promise<{ success: boolean; id: string }> {
  return adminRequestJson(
    `/admin/studios/${encodeURIComponent(studioId)}/paper-sizes/${encodeURIComponent(sizeId)}`,
    { method: 'DELETE' },
    customFetch
  );
}

export async function adminUpdateStudioPrintSettings(
  studioId: string,
  payload: AdminStudioPrintSettingsRequest,
  customFetch: typeof fetch = fetch
): Promise<{ success: boolean; settings: StudioSettings }> {
  return adminRequestJson(
    `/admin/studios/${encodeURIComponent(studioId)}/print-settings`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    customFetch
  );
}

export async function getAdminStudioReportSummary(
  studioId: string,
  customFetch: typeof fetch = fetch
): Promise<AdminStudioPrintReportSummary> {
  return adminRequestJson<AdminStudioPrintReportSummary>(
    `/admin/studios/${encodeURIComponent(studioId)}/reports/summary`,
    { method: 'GET' },
    customFetch
  );
}

export async function listAdminStudioOrders(
  studioId: string,
  query: { status?: string; limit?: number; skip?: number } = {},
  customFetch: typeof fetch = fetch
): Promise<{ orders: OrderRecord[]; total: number }> {
  const params = new URLSearchParams();
  if (query.status) params.set('status', query.status);
  if (query.limit) params.set('limit', String(query.limit));
  if (query.skip !== undefined) params.set('skip', String(query.skip));
  const qs = params.toString();
  return adminRequestJson(
    `/admin/studios/${encodeURIComponent(studioId)}/reports/orders${qs ? `?${qs}` : ''}`,
    { method: 'GET' },
    customFetch
  );
}

export async function listAdminStudioPrintJobs(
  studioId: string,
  query: { printerId?: string; status?: string; limit?: number; skip?: number } = {},
  customFetch: typeof fetch = fetch
): Promise<{ jobs: PrintJobRecord[]; total: number }> {
  const params = new URLSearchParams();
  if (query.printerId) params.set('printerId', query.printerId);
  if (query.status) params.set('status', query.status);
  if (query.limit) params.set('limit', String(query.limit));
  if (query.skip !== undefined) params.set('skip', String(query.skip));
  const qs = params.toString();
  return adminRequestJson(
    `/admin/studios/${encodeURIComponent(studioId)}/reports/print-jobs${qs ? `?${qs}` : ''}`,
    { method: 'GET' },
    customFetch
  );
}
