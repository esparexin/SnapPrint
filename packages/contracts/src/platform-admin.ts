import { z } from 'zod';
import { EmailSchema } from './identity.js';
import { OptionalIndianMobileE164Schema } from './phone.js';
import {
  ADMIN_PAGE_SIZE_MAX,
  createPaginatedQueryShape,
  SortDirectionSchema,
} from './pagination.js';
import {
  StudioIdSchema,
  StudioNameSchema,
  StudioSlugSchema,
  StudioStatusSchema,
} from './tenant.js';
import { ShopPaymentSettingsSchema } from './shop-onboarding.js';
import { SubscriptionPlanIdSchema, SubscriptionStatusSchema } from './subscription.js';

export const PlatformMetricsResponseSchema = z.object({
  totalStudios: z.number().int().nonnegative(),
  activeStudios: z.number().int().nonnegative(),
  onboardingStudios: z.number().int().nonnegative(),
  suspendedStudios: z.number().int().nonnegative(),
  totalOrdersCount: z.number().int().nonnegative(),
  totalPaidVolumeMinor: z.number().int().nonnegative(),
  currency: z.string().min(3).max(3).default('INR'),
});
export type PlatformMetricsResponse = z.infer<typeof PlatformMetricsResponseSchema>;

export const PlatformStudioItemSchema = z.object({
  id: StudioIdSchema,
  slug: StudioSlugSchema,
  name: StudioNameSchema,
  status: StudioStatusSchema,
  ownerUserId: z.string().optional(),
  ownerName: z.string().optional(),
  ownerEmail: z.string().email().optional(),
  contactPhone: z.string().optional(),
  contactEmail: z.string().email().optional(),
  isAcceptingOrders: z.boolean().optional(),
  printerCount: z.number().int().nonnegative().optional(),
  payment: ShopPaymentSettingsSchema.optional(),
  subscription: z
    .object({
      plan: SubscriptionPlanIdSchema,
      status: SubscriptionStatusSchema,
      startsAt: z.string().optional(),
      expiresAt: z.string().optional(),
    })
    .nullable()
    .optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type PlatformStudioItem = z.infer<typeof PlatformStudioItemSchema>;

export const PlatformDirectoryStatusFilterSchema = z.enum([
  ...StudioStatusSchema.options,
  'pending_onboarding',
]);
export type PlatformDirectoryStatusFilter = z.infer<typeof PlatformDirectoryStatusFilterSchema>;

export const ListPlatformStudiosQuerySchema = z.object({
  status: PlatformDirectoryStatusFilterSchema.optional(),
  sortDir: SortDirectionSchema.optional(),
  ...createPaginatedQueryShape(50),
});
export type ListPlatformStudiosQuery = z.infer<typeof ListPlatformStudiosQuerySchema>;

export const ListPlatformStudiosResponseSchema = z.object({
  studios: z.array(PlatformStudioItemSchema),
  total: z.number().int().nonnegative(),
});
export type ListPlatformStudiosResponse = z.infer<typeof ListPlatformStudiosResponseSchema>;

export const UpdatePlatformStudioStatusRequestSchema = z.object({
  status: z.enum(['active', 'suspended', 'pending_review', 'closed']),
  reason: z.string().trim().min(3).max(500).optional(),
});

export type UpdatePlatformStudioStatusRequest = z.infer<
  typeof UpdatePlatformStudioStatusRequestSchema
>;

export const UpdatePlatformStudioStatusResponseSchema = z.object({
  studio: PlatformStudioItemSchema,
});
export type UpdatePlatformStudioStatusResponse = z.infer<
  typeof UpdatePlatformStudioStatusResponseSchema
>;

export const PlatformAuditEntrySchema = z.object({
  id: z.string().min(1),
  timestamp: z.string().datetime(),
  actorId: z.string().min(1),
  actorLabel: z.string().optional(),
  action: z.string().min(1).max(100),
  targetType: z.string().min(1).max(50),
  targetId: z.string().min(1).max(100),
  targetLabel: z.string().optional(),
  reason: z.string().max(500).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});
export type PlatformAuditEntry = z.infer<typeof PlatformAuditEntrySchema>;

export const ListPlatformAuditLogsQuerySchema = z.object({
  action: z.string().trim().max(100).optional(),
  targetType: z.string().trim().max(50).optional(),
  ...createPaginatedQueryShape(50),
});
export type ListPlatformAuditLogsQuery = z.infer<typeof ListPlatformAuditLogsQuerySchema>;

export const ListPlatformAuditLogsResponseSchema = z.object({
  auditLogs: z.array(PlatformAuditEntrySchema),
  total: z.number().int().nonnegative(),
});
export type ListPlatformAuditLogsResponse = z.infer<typeof ListPlatformAuditLogsResponseSchema>;

export const PlatformUserScopeFilterSchema = z.enum(['all', 'platform_admin', 'tenant']);
export type PlatformUserScopeFilter = z.infer<typeof PlatformUserScopeFilterSchema>;

export const ListPlatformUsersQuerySchema = z.object({
  scope: PlatformUserScopeFilterSchema.default('all').optional(),
  ...createPaginatedQueryShape(50),
});
export type ListPlatformUsersQuery = z.infer<typeof ListPlatformUsersQuerySchema>;

export const PlatformUserCountsSchema = z.object({
  all: z.number().int().nonnegative(),
  platform_admin: z.number().int().nonnegative(),
  tenant: z.number().int().nonnegative(),
});
export type PlatformUserCounts = z.infer<typeof PlatformUserCountsSchema>;

export const PlatformUserItemSchema = z.object({
  id: z.string().min(1),
  email: z.string().email(),
  name: z.string().min(1),
  phone: z.string().optional(),
  status: z.enum(['active', 'suspended', 'pending_verification']),
  role: z.enum(['platform_admin', 'studio_owner', 'studio_staff']),
  studioId: z.string().nullable().optional(),
  studioName: z.string().nullable().optional(),
  createdAt: z.string().datetime(),
});
export type PlatformUserItem = z.infer<typeof PlatformUserItemSchema>;

export const ListPlatformUsersResponseSchema = z.object({
  users: z.array(PlatformUserItemSchema),
  total: z.number().int().nonnegative(),
  counts: PlatformUserCountsSchema.optional(),
});
export type ListPlatformUsersResponse = z.infer<typeof ListPlatformUsersResponseSchema>;

export { ADMIN_PAGE_SIZE_MAX };

export const CreatePlatformAdminUserRequestSchema = z.object({
  email: EmailSchema,
  name: z.string().trim().min(1).max(120),
  phone: OptionalIndianMobileE164Schema,
});
export type CreatePlatformAdminUserRequest = z.infer<typeof CreatePlatformAdminUserRequestSchema>;

export const CreatePlatformAdminUserResponseSchema = z.object({
  success: z.boolean(),
  user: PlatformUserItemSchema,
});
export type CreatePlatformAdminUserResponse = z.infer<typeof CreatePlatformAdminUserResponseSchema>;

export const UpdatePlatformUserStatusRequestSchema = z.object({
  status: z.enum(['active', 'suspended']),
});
export type UpdatePlatformUserStatusRequest = z.infer<typeof UpdatePlatformUserStatusRequestSchema>;

export const UpdatePlatformUserStatusResponseSchema = z.object({
  success: z.boolean(),
  userId: z.string().min(1),
  status: z.enum(['active', 'suspended']),
});
export type UpdatePlatformUserStatusResponse = z.infer<
  typeof UpdatePlatformUserStatusResponseSchema
>;

export const AdminOverrideSubscriptionRequestSchema = z.object({
  plan: SubscriptionPlanIdSchema,
  durationDays: z.coerce.number().int().positive().max(3650).optional(),
  reason: z.string().trim().min(3).max(500),
});
export type AdminOverrideSubscriptionRequest = z.infer<
  typeof AdminOverrideSubscriptionRequestSchema
>;

export const AdminOverrideSubscriptionResponseSchema = z.object({
  success: z.boolean(),
  subscription: z.object({
    studioId: StudioIdSchema.optional(),
    plan: SubscriptionPlanIdSchema,
    status: SubscriptionStatusSchema,
    startsAt: z.string(),
    expiresAt: z.string(),
    updatedAt: z.string(),
  }),
});
export type AdminOverrideSubscriptionResponse = z.infer<
  typeof AdminOverrideSubscriptionResponseSchema
>;
