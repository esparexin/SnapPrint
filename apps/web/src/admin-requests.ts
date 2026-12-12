import { authenticatedRequestKey, RequestKey } from './request-store';

export const ADMIN_STALE_MS = 30_000;
export const ADMIN_DIRECTORY_PAGE_SIZE = 10;
export const ADMIN_REPORT_PAGE_SIZE = 10;

export function adminRequestKey(...parts: RequestKey) {
  return authenticatedRequestKey('admin', ...parts);
}
