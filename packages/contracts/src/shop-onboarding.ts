import { z } from 'zod';
import { EmailSchema } from './identity.js';
import { ClearableIndianMobile10Schema, OptionalIndianMobile10Schema } from './phone.js';
import {
  ShopPaymentSettings,
  ShopPaymentSettingsSchema,
  StudioNameSchema,
  StudioSchema,
  StudioSlugSchema,
  StudioStatusSchema,
} from './tenant.js';
export { ShopPaymentSettingsSchema, type ShopPaymentSettings };
import { PaperSizeSchema } from './document-print.js';

export const ReservedSlugs = [
  'admin',
  'administrator',
  'api',
  'app',
  'assets',
  'auth',
  'billing',
  'cart',
  'checkout',
  'config',
  'dashboard',
  'doc',
  'docs',
  'download',
  'gov',
  'government',
  'health',
  'help',
  'home',
  'login',
  'logout',
  'null',
  'offline',
  'online',
  'operator',
  'order',
  'orders',
  'pay',
  'payment',
  'payments',
  'platform',
  'police',
  'print',
  'privacy',
  'public',
  'qr',
  'ready',
  'register',
  'root',
  's',
  'settings',
  'signin',
  'signout',
  'signup',
  'snapprint',
  'staff',
  'status',
  'studio',
  'studios',
  'support',
  'terms',
  'test',
  'undefined',
  'user',
  'users',
  'webhook',
  'webhooks',
  'xerox',
] as const;

export const ReservedSlugSchema = z.enum(ReservedSlugs);
export type ReservedSlug = z.infer<typeof ReservedSlugSchema>;

const ShopWorkingHoursFields = {
  openTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, {
    message: 'Open time must be in HH:MM 24-hour format (e.g. 09:00)',
  }),
  closeTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, {
    message: 'Close time must be in HH:MM 24-hour format (e.g. 21:00)',
  }),
  closedDays: z.array(
    z.enum(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'])
  ),
};

export const ShopWorkingHoursSchema = z.object({
  openTime: ShopWorkingHoursFields.openTime.default('09:00'),
  closeTime: ShopWorkingHoursFields.closeTime.default('21:00'),
  closedDays: ShopWorkingHoursFields.closedDays.default(['sunday']),
});
export type ShopWorkingHours = z.infer<typeof ShopWorkingHoursSchema>;

export const ShopLocationSchema = z.object({
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100).optional(),
  pincode: z
    .string()
    .regex(/^\d{6}$/, { message: 'Pincode must be exactly 6 digits' })
    .optional(),
  addressLine: z.string().trim().max(250).optional(),
});
export type ShopLocation = z.infer<typeof ShopLocationSchema>;

const ShopCapabilitiesFields = {
  autoPrintMaxPages: z.number().int().min(1).max(500),
  isAutoPrintEnabled: z.boolean(),
  supportsColor: z.boolean(),
  supportsBlackAndWhite: z.boolean(),
  supportedPaperSizes: z.array(PaperSizeSchema).min(1),
};

export const ShopCapabilitiesConfigSchema = z.object({
  autoPrintMaxPages: ShopCapabilitiesFields.autoPrintMaxPages.default(30),
  isAutoPrintEnabled: ShopCapabilitiesFields.isAutoPrintEnabled.default(true),
  supportsColor: ShopCapabilitiesFields.supportsColor.default(true),
  supportsBlackAndWhite: ShopCapabilitiesFields.supportsBlackAndWhite.default(true),
  supportedPaperSizes: ShopCapabilitiesFields.supportedPaperSizes.default(['A4']),
});
export type ShopCapabilitiesConfig = z.infer<typeof ShopCapabilitiesConfigSchema>;

export const CreateShopRequestSchema = z.object({
  name: StudioNameSchema,
  slug: StudioSlugSchema,
  tagline: z.string().trim().max(160).optional(),
  contactPhone: OptionalIndianMobile10Schema,
  contactEmail: EmailSchema.optional(),
  location: ShopLocationSchema,
  workingHours: ShopWorkingHoursSchema.optional().default({
    openTime: '09:00',
    closeTime: '21:00',
    closedDays: ['sunday'],
  }),
  capabilities: ShopCapabilitiesConfigSchema.optional().default({
    autoPrintMaxPages: 30,
    isAutoPrintEnabled: true,
    supportsColor: true,
    supportsBlackAndWhite: true,
    supportedPaperSizes: ['A4'],
  }),
  payment: ShopPaymentSettingsSchema.optional().default({
    enableCounterPayment: true,
    enableOnlinePayment: false,
    isRazorpayConfirmed: false,
  }),
});
export type CreateShopRequest = z.infer<typeof CreateShopRequestSchema>;
export type CreateShopInput = z.input<typeof CreateShopRequestSchema>;

export const UpdateShopProfileRequestSchema = z.object({
  name: StudioNameSchema.optional(),
  slug: StudioSlugSchema.optional(),
  tagline: z.string().trim().max(160).optional(),
  contactPhone: ClearableIndianMobile10Schema,
  contactEmail: EmailSchema.optional(),
  location: ShopLocationSchema.partial().optional(),
  workingHours: z.object(ShopWorkingHoursFields).partial().optional(),
  capabilities: z.object(ShopCapabilitiesFields).partial().optional(),
  payment: ShopPaymentSettingsSchema.optional(),
});
export type UpdateShopProfileRequest = z.infer<typeof UpdateShopProfileRequestSchema>;
export type UpdateShopProfileInput = z.input<typeof UpdateShopProfileRequestSchema>;

export const ShopActivationRequestSchema = z.object({
  confirmReady: z.boolean().refine((val) => val === true, {
    message: 'You must confirm operational readiness to activate the shop',
  }),
});
export type ShopActivationRequest = z.infer<typeof ShopActivationRequestSchema>;

export const ShopActivationResponseSchema = z.object({
  studioId: z.string(),
  status: StudioStatusSchema,
  activatedAt: z.string().datetime(),
  publicUrl: z.string().min(1),
});
export type ShopActivationResponse = z.infer<typeof ShopActivationResponseSchema>;

export const VerifyRazorpayConfigRequestSchema = z.object({
  keyId: z.string().trim().min(1),
  keySecret: z.string().trim().min(1),
});
export type VerifyRazorpayConfigRequest = z.infer<typeof VerifyRazorpayConfigRequestSchema>;

export const VerifyRazorpayConfigResponseSchema = z.object({
  isConfirmed: z.boolean(),
  message: z.string(),
});
export type VerifyRazorpayConfigResponse = z.infer<typeof VerifyRazorpayConfigResponseSchema>;

export const StudioReadinessSchema = z.object({
  canActivate: z.boolean(),
  errors: z.array(z.string()),
});
export type StudioReadiness = z.infer<typeof StudioReadinessSchema>;

export const StudioOnboardingProfileSchema = StudioSchema.extend({
  contactPhone: z.string().trim().min(1).max(20).optional(),
  contactEmail: EmailSchema.optional(),
  location: ShopLocationSchema.optional(),
  workingHours: ShopWorkingHoursSchema.optional(),
  capabilities: ShopCapabilitiesConfigSchema.optional(),
  payment: ShopPaymentSettingsSchema.optional(),
  readiness: StudioReadinessSchema.optional(),
});
export type StudioOnboardingProfile = z.infer<typeof StudioOnboardingProfileSchema>;

export const MyStudiosResponseSchema = z.object({
  studios: z.array(StudioOnboardingProfileSchema.extend({ readiness: StudioReadinessSchema })),
});
export type MyStudiosResponse = z.infer<typeof MyStudiosResponseSchema>;
