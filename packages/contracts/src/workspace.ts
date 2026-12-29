import { z } from 'zod';
import { EmailSchema, UserIdSchema, UserRoleSchema, UserStatusSchema } from './identity.js';
import { ClearableIndianMobile10Schema } from './phone.js';
import { StudioIdSchema, StudioSchema } from './tenant.js';

export const PrintVolumeMetricsSchema = z.object({
  bwPages: z.number().int().nonnegative(),
  colorPages: z.number().int().nonnegative(),
  totalSheets: z.number().int().nonnegative(),
});

export type PrintVolumeMetrics = z.infer<typeof PrintVolumeMetricsSchema>;

export const StudioMetricsResponseSchema = z.object({
  todayOrdersCount: z.number().int().nonnegative(),
  todayPaidCollectionsMinor: z.number().int().nonnegative(),
  pendingOrdersCount: z.number().int().nonnegative(),
  printVolume: PrintVolumeMetricsSchema,
  currency: z.string().default('INR'),
});

export type StudioMetricsResponse = z.infer<typeof StudioMetricsResponseSchema>;

export const StaffMemberStatusSchema = z.enum(['active', 'invited', 'revoked']);

export type StaffMemberStatus = z.infer<typeof StaffMemberStatusSchema>;

export const StaffMemberSchema = z.object({
  id: z.string().min(1),
  userId: UserIdSchema,
  studioId: StudioIdSchema,
  email: EmailSchema.optional(),
  name: z.string().trim().min(1).max(120).optional(),
  role: UserRoleSchema,
  status: StaffMemberStatusSchema,
  createdAt: z.string().datetime(),
  invitedByUserId: UserIdSchema.optional(),
});

export type StaffMember = z.infer<typeof StaffMemberSchema>;

export const StaffRosterResponseSchema = z.object({
  staff: z.array(StaffMemberSchema),
});

export type StaffRosterResponse = z.infer<typeof StaffRosterResponseSchema>;

export const InviteStaffRequestSchema = z.object({
  email: EmailSchema,
  name: z.string().trim().min(1).max(120).optional(),
  role: z.literal('studio_staff').default('studio_staff').optional(),
});

export type InviteStaffRequest = z.input<typeof InviteStaffRequestSchema>;

export const InviteStaffResponseSchema = z.object({
  success: z.boolean(),
  staff: StaffMemberSchema,
});

export type InviteStaffResponse = z.infer<typeof InviteStaffResponseSchema>;

export const RevokeStaffResponseSchema = z.object({
  success: z.boolean(),
  membershipId: z.string(),
  status: z.literal('revoked'),
});

export type RevokeStaffResponse = z.infer<typeof RevokeStaffResponseSchema>;

export const UpdateStudioProfileRequestSchema = z.object({
  tagline: z.string().trim().max(160).optional(),
  contactPhone: ClearableIndianMobile10Schema,
  address: z.string().trim().max(140).optional(),
  isAcceptingOrders: z.boolean().optional(),
  autoPrintMaxPages: z.number().int().min(1).max(500).optional(),
  isAutoPrintEnabled: z.boolean().optional(),
});

export type UpdateStudioProfileRequest = z.infer<typeof UpdateStudioProfileRequestSchema>;

export const AddStaffDirectRequestSchema = z.object({
  userId: UserIdSchema,
  role: UserRoleSchema.refine((r) => r !== 'platform_admin', {
    message: 'Cannot assign platform_admin role via studio staff management',
  }),
});
export type AddStaffDirectRequest = z.infer<typeof AddStaffDirectRequestSchema>;

export const OperatorStudioSummarySchema = z.object({
  studio: StudioSchema,
  role: UserRoleSchema.optional(),
  status: UserStatusSchema.optional(),
});
export type OperatorStudioSummary = z.infer<typeof OperatorStudioSummarySchema>;

export const OperatorStudiosResponseSchema = z.array(OperatorStudioSummarySchema);
export type OperatorStudiosResponse = z.infer<typeof OperatorStudiosResponseSchema>;

export const StudioDetailsResponseSchema = z.object({
  studio: StudioSchema,
  role: UserRoleSchema,
  permissions: z.array(z.string()),
});
export type StudioDetailsResponse = z.infer<typeof StudioDetailsResponseSchema>;

export const StudioProfileUpdateResponseSchema = z.object({
  studio: StudioSchema,
});
export type StudioProfileUpdateResponse = z.infer<typeof StudioProfileUpdateResponseSchema>;

export const StaffRosterArrayResponseSchema = z.array(StaffMemberSchema);
export type StaffRosterArrayResponse = z.infer<typeof StaffRosterArrayResponseSchema>;
