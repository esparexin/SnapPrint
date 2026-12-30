import {
  ADMIN_DIRECTORY_PAGE_SIZE,
  ADMIN_PAGE_SIZE_DEFAULT,
  ADMIN_REPORT_PAGE_SIZE,
  ADMIN_SEARCH_DEBOUNCE_MS,
  ADMIN_STUDIO_OPTIONS_MAX,
} from '@snapprint/contracts';
import { authenticatedRequestKey, RequestKey } from './request-store';

export {
  ADMIN_DIRECTORY_PAGE_SIZE,
  ADMIN_PAGE_SIZE_DEFAULT,
  ADMIN_REPORT_PAGE_SIZE,
  ADMIN_SEARCH_DEBOUNCE_MS,
  ADMIN_STUDIO_OPTIONS_MAX,
};

export const ADMIN_STALE_MS = 30_000;

export function adminRequestKey(...parts: RequestKey) {
  return authenticatedRequestKey('admin', ...parts);
}
