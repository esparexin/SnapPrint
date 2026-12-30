import { z } from 'zod';
import { NullableIndianMobileE164Schema } from './phone.js';
import { EmailSchema } from './schemas.js';
import { StudioIdSchema } from './tenant.js';

export { EmailSchema };

export const UserRoleSchema = z.enum(['platform_admin', 'studio_owner', 'studio_staff']);

export type UserRole = z.infer<typeof UserRoleSchema>;

export const PermissionSchema = z.enum([
  'manage_platform',
  'manage_studio',
  'manage_catalog',
  'manage_printers',
  'view_orders',
  'manage_order_status',
  'download_assets',
  'record_payments',
  'manage_staff',
  'view_analytics',
]);

export type Permission = z.infer<typeof PermissionSchema>;

export const UserStatusSchema = z.enum(['active', 'suspended', 'invited', 'deleted', 'closed']);

export type UserStatus = z.infer<typeof UserStatusSchema>;

export const UserAddressSchema = z.object({
  addressLine1: z.string().trim().min(3).max(250),
  addressLine2: z.string().trim().max(250).optional(),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  pincode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, { message: 'Pincode must be exactly 6 digits' }),
  country: z.string().trim().min(2).max(100).default('India'),
});

export type UserAddress = z.infer<typeof UserAddressSchema>;

export const UserIdSchema = z
  .string()
  .min(3)
  .max(64)
  .regex(/^[a-z0-9_-]+$/, {
    message:
      'UserId must consist only of lowercase alphanumeric characters, dashes, or underscores',
  });

export type UserId = z.infer<typeof UserIdSchema>;

export const UserSchema = z.object({
  id: UserIdSchema,
  email: EmailSchema,
  name: z.string().trim().min(1).max(120),
  phone: z.string().optional(),
  address: UserAddressSchema.optional(),
  status: UserStatusSchema,
  termsAcceptedVersion: z.string().optional(),
  termsAcceptedAt: z.string().datetime().optional(),
  privacyPolicyAcceptedVersion: z.string().optional(),
  privacyPolicyAcceptedAt: z.string().datetime().optional(),
  deletedAt: z.string().datetime().optional(),
  deletedBy: z.string().optional(),
  deletionReason: z.string().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type User = z.infer<typeof UserSchema>;

export const UserWithPasswordHashSchema = UserSchema.extend({
  passwordHash: z.string().min(1).nullable().optional(),
});

export type UserWithPasswordHash = z.infer<typeof UserWithPasswordHashSchema>;

export const UserMembershipSchema = z.object({
  userId: UserIdSchema,
  studioId: StudioIdSchema.nullable(),
  studioName: z.string().trim().min(1).max(160).optional(),
  role: UserRoleSchema,
  status: UserStatusSchema,
  createdAt: z.string().datetime(),
});

export type UserMembership = z.infer<typeof UserMembershipSchema>;

export const OperatorSessionStatusSchema = z.enum(['active', 'revoked']);

export type OperatorSessionStatus = z.infer<typeof OperatorSessionStatusSchema>;

export const OperatorSessionSchema = z.object({
  sessionId: z.string().min(16).max(128),
  userId: UserIdSchema,
  status: OperatorSessionStatusSchema,
  createdAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
  absoluteExpiresAt: z.string().datetime().optional(),
  lastActiveAt: z.string().datetime(),
});

export type OperatorSession = z.infer<typeof OperatorSessionSchema>;

export const LoginRequestSchema = z.object({
  email: EmailSchema,
  password: z.string().min(8, { message: 'Password must be at least 8 characters long' }).max(128),
});

export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const AuthResponseSchema = z.object({
  user: UserSchema,
  memberships: z.array(UserMembershipSchema),
});

export type AuthResponse = z.infer<typeof AuthResponseSchema>;

export const UpdateUserProfileRequestSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  phone: NullableIndianMobileE164Schema,
  address: UserAddressSchema.nullable().optional(),
});

export type UpdateUserProfileRequest = z.infer<typeof UpdateUserProfileRequestSchema>;

export const UpdateUserProfileResponseSchema = z.object({
  user: UserSchema,
});
export type UpdateUserProfileResponse = z.infer<typeof UpdateUserProfileResponseSchema>;

export const CloseUserAccountRequestSchema = z.object({
  reason: z.string().trim().min(3).max(500).optional(),
  confirmPhrase: z.literal('CLOSE MY ACCOUNT'),
});

export type CloseUserAccountRequest = z.infer<typeof CloseUserAccountRequestSchema>;

export const CloseUserAccountResponseSchema = z.object({
  statusCode: z.number().int().optional(),
  message: z.string(),
});
export type CloseUserAccountResponse = z.infer<typeof CloseUserAccountResponseSchema>;

export const LogoutResponseSchema = z.object({
  statusCode: z.number().int(),
  message: z.string(),
});
export type LogoutResponse = z.infer<typeof LogoutResponseSchema>;
