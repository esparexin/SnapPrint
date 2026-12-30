import { z } from 'zod';

export const ADMIN_PAGE_SIZE_DEFAULT = 20;
export const ADMIN_DIRECTORY_PAGE_SIZE = 10;
export const ADMIN_REPORT_PAGE_SIZE = 10;
export const ADMIN_PAGE_SIZE_MAX = 100;
export const ADMIN_STUDIO_OPTIONS_MAX = 250;
export const ADMIN_SEARCH_MAX_LENGTH = 100;
export const ADMIN_SEARCH_DEBOUNCE_MS = 250;

export const SortDirectionSchema = z.enum(['asc', 'desc']);
export type SortDirection = z.infer<typeof SortDirectionSchema>;

export const AdminSearchQuerySchema = z.string().trim().max(ADMIN_SEARCH_MAX_LENGTH);

export function createPaginatedQueryShape(defaultLimit: number = ADMIN_PAGE_SIZE_DEFAULT) {
  return {
    search: AdminSearchQuerySchema.optional(),
    limit: z.coerce.number().int().min(1).max(ADMIN_PAGE_SIZE_MAX).default(defaultLimit).optional(),
    skip: z.coerce.number().int().nonnegative().default(0).optional(),
  };
}
