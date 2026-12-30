import {
  AdminStudioJobsReportQuery,
  AdminStudioJobsReportResponse,
  AdminStudioJobsReportResponseSchema,
  AdminStudioOrdersReportQuery,
  AdminStudioOrdersReportResponse,
  AdminStudioOrdersReportResponseSchema,
  AdminStudioPrintReportSummary,
  AdminStudioPrintReportSummarySchema,
  AdminStudioPrintersResponse,
  AdminStudioPrintersResponseSchema,
  AdminUpdatePrinterRequest,
  AdminUpdatePrinterRequestSchema,
  AdminUpdatePrinterResponse,
  AdminUpdatePrinterResponseSchema,
  CreateCustomPaperSizeRequest,
  CustomPaperSize,
  CustomPaperSizeSchema,
  DeleteCustomPaperSizeResponse,
  DeleteCustomPaperSizeResponseSchema,
  UpdateCustomPaperSizeRequest,
  UpdateCustomPaperSizeRequestSchema,
} from '@snapprint/contracts';
import { adminRequestJson } from './platform-admin-client.js';
import { adminRequestKey } from './admin-requests.js';

export async function getAdminStudioPrinters(
  studioId: string,
  customFetch: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<AdminStudioPrintersResponse> {
  return adminRequestJson<AdminStudioPrintersResponse>(
    `/admin/studios/${encodeURIComponent(studioId)}/printers`,
    { method: 'GET', signal },
    customFetch,
    AdminStudioPrintersResponseSchema
  );
}

export async function adminUpdatePrinter(
  studioId: string,
  printerId: string,
  payload: AdminUpdatePrinterRequest,
  customFetch: typeof fetch = fetch
): Promise<AdminUpdatePrinterResponse> {
  const validated = AdminUpdatePrinterRequestSchema.parse(payload);
  return adminRequestJson(
    `/admin/studios/${encodeURIComponent(studioId)}/printers/${encodeURIComponent(printerId)}`,
    { method: 'PATCH', body: JSON.stringify(validated) },
    customFetch,
    AdminUpdatePrinterResponseSchema,
    [
      adminRequestKey('printers', studioId),
      adminRequestKey('studio-options'),
      adminRequestKey('reports', studioId, 'summary'),
    ]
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
    customFetch,
    CustomPaperSizeSchema,
    [adminRequestKey('printers', studioId), adminRequestKey('reports', studioId, 'summary')]
  );
}

export async function adminUpdateCustomPaperSize(
  studioId: string,
  sizeId: string,
  payload: UpdateCustomPaperSizeRequest,
  customFetch: typeof fetch = fetch
): Promise<CustomPaperSize> {
  const validated = UpdateCustomPaperSizeRequestSchema.parse(payload);
  return adminRequestJson<CustomPaperSize>(
    `/admin/studios/${encodeURIComponent(studioId)}/paper-sizes/${encodeURIComponent(sizeId)}`,
    { method: 'PATCH', body: JSON.stringify(validated) },
    customFetch,
    CustomPaperSizeSchema,
    [adminRequestKey('printers', studioId), adminRequestKey('reports', studioId, 'summary')]
  );
}

export async function adminDeleteCustomPaperSize(
  studioId: string,
  sizeId: string,
  customFetch: typeof fetch = fetch
): Promise<DeleteCustomPaperSizeResponse> {
  return adminRequestJson(
    `/admin/studios/${encodeURIComponent(studioId)}/paper-sizes/${encodeURIComponent(sizeId)}`,
    { method: 'DELETE' },
    customFetch,
    DeleteCustomPaperSizeResponseSchema,
    [adminRequestKey('printers', studioId), adminRequestKey('reports', studioId, 'summary')]
  );
}

export async function getAdminStudioReportSummary(
  studioId: string,
  customFetch: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<AdminStudioPrintReportSummary> {
  return adminRequestJson<AdminStudioPrintReportSummary>(
    `/admin/studios/${encodeURIComponent(studioId)}/reports/summary`,
    { method: 'GET', signal },
    customFetch,
    AdminStudioPrintReportSummarySchema
  );
}

export async function listAdminStudioOrders(
  studioId: string,
  query: AdminStudioOrdersReportQuery = {},
  customFetch: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<AdminStudioOrdersReportResponse> {
  const params = new URLSearchParams();
  if (query.status) params.set('status', query.status);
  if (query.limit) params.set('limit', String(query.limit));
  if (query.skip !== undefined) params.set('skip', String(query.skip));
  const qs = params.toString();
  return adminRequestJson(
    `/admin/studios/${encodeURIComponent(studioId)}/reports/orders${qs ? `?${qs}` : ''}`,
    { method: 'GET', signal },
    customFetch,
    AdminStudioOrdersReportResponseSchema
  );
}

export async function listAdminStudioPrintJobs(
  studioId: string,
  query: AdminStudioJobsReportQuery = {},
  customFetch: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<AdminStudioJobsReportResponse> {
  const params = new URLSearchParams();
  if (query.printerId) params.set('printerId', query.printerId);
  if (query.status) params.set('status', query.status);
  if (query.limit) params.set('limit', String(query.limit));
  if (query.skip !== undefined) params.set('skip', String(query.skip));
  const qs = params.toString();
  return adminRequestJson(
    `/admin/studios/${encodeURIComponent(studioId)}/reports/print-jobs${qs ? `?${qs}` : ''}`,
    { method: 'GET', signal },
    customFetch,
    AdminStudioJobsReportResponseSchema
  );
}
