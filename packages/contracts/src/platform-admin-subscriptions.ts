import { z } from 'zod';
import {
  ADMIN_STUDIO_OPTIONS_MAX,
  createPaginatedQueryShape,
  SortDirectionSchema,
} from './pagination.js';
import {
  StudioIdSchema,
  StudioNameSchema,
  StudioSlugSchema,
  StudioStatusSchema,
} from './tenant.js';
import { PlatformStudioItemSchema } from './platform-admin.js';

export const PlatformStudioOptionSchema = z.object({
  id: StudioIdSchema,
  slug: StudioSlugSchema,
  name: StudioNameSchema,
  status: StudioStatusSchema,
  printerCount: z.number().int().nonnegative().default(0),
});
export type PlatformStudioOption = z.infer<typeof PlatformStudioOptionSchema>;

export const ListPlatformStudioOptionsQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(ADMIN_STUDIO_OPTIONS_MAX)
    .default(ADMIN_STUDIO_OPTIONS_MAX)
    .optional(),
  skip: z.coerce.number().int().nonnegative().default(0).optional(),
});
export type ListPlatformStudioOptionsQuery = z.infer<typeof ListPlatformStudioOptionsQuerySchema>;

export const ListPlatformStudioOptionsResponseSchema = z.object({
  studios: z.array(PlatformStudioOptionSchema),
  total: z.number().int().nonnegative(),
});
export type ListPlatformStudioOptionsResponse = z.infer<
  typeof ListPlatformStudioOptionsResponseSchema
>;

export const SubscriptionCategoryFilterSchema = z.enum([
  'all',
  'active',
  'free',
  'paid',
  'none',
  'expired',
]);
export type SubscriptionCategoryFilter = z.infer<typeof SubscriptionCategoryFilterSchema>;

export const SubscriptionSortColumnSchema = z.enum([
  'studio',
  'category',
  'plan',
  'startsAt',
  'expiresAt',
  'remaining',
]);
export type SubscriptionSortColumn = z.infer<typeof SubscriptionSortColumnSchema>;

export const ListPlatformSubscriptionsQuerySchema = z.object({
  filter: SubscriptionCategoryFilterSchema.default('all').optional(),
  sortBy: SubscriptionSortColumnSchema.default('studio').optional(),
  sortDir: SortDirectionSchema.default('asc').optional(),
  ...createPaginatedQueryShape(20),
});
export type ListPlatformSubscriptionsQuery = z.infer<typeof ListPlatformSubscriptionsQuerySchema>;

export const PlatformSubscriptionCountsSchema = z.object({
  total: z.number().int().nonnegative(),
  active: z.number().int().nonnegative(),
  free: z.number().int().nonnegative(),
  paid: z.number().int().nonnegative(),
  expired: z.number().int().nonnegative(),
  none: z.number().int().nonnegative(),
});
export type PlatformSubscriptionCounts = z.infer<typeof PlatformSubscriptionCountsSchema>;

export const ListPlatformSubscriptionsResponseSchema = z.object({
  studios: z.array(PlatformStudioItemSchema),
  total: z.number().int().nonnegative(),
  counts: PlatformSubscriptionCountsSchema,
});
export type ListPlatformSubscriptionsResponse = z.infer<
  typeof ListPlatformSubscriptionsResponseSchema
>;
