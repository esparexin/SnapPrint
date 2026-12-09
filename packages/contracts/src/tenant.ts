import { z } from 'zod';
import { PrintableMarginsMmSchema, PrintScalingSchema } from './print-options.js';

export const StudioIdSchema = z
  .string()
  .min(3)
  .max(64)
  .regex(/^[a-z0-9_-]+$/, {
    message:
      'StudioId must consist only of lowercase alphanumeric characters, dashes, or underscores',
  });

export type StudioId = z.infer<typeof StudioIdSchema>;

export const StudioStatusSchema = z.enum([
  'onboarding',
  'pending_review',
  'active',
  'suspended',
  'closed',
]);

export type StudioStatus = z.infer<typeof StudioStatusSchema>;

export const SheetPricingRateSchema = z.object({
  singleSidedMinor: z.number().int().nonnegative(),
  doubleSidedMinor: z.number().int().nonnegative(),
});
export type SheetPricingRateContract = z.infer<typeof SheetPricingRateSchema>;

export const StudioPrintRatesSchema = z.record(
  z.string(),
  z.record(z.string(), SheetPricingRateSchema)
);
export type StudioPrintRatesContract = z.infer<typeof StudioPrintRatesSchema>;

export const StudioSettingsSchema = z.object({
  currency: z.string().length(3).default('INR'),
  contactPhone: z.string().min(5).max(20).optional(),
  contactEmail: z.string().email().optional(),
  /**
   * @deprecated Legacy quota field retained optional and non-enforcing for backward schema compatibility.
   * Printer capacity (registered, enabled, Primary, and Backup) is unbounded across all plans.
   */
  maxActivePrinters: z.number().int().min(1).optional(),
  autoApproveOrders: z.boolean().default(false),
  paymentPolicy: z
    .enum(['payment_required', 'pay_at_counter'])
    .default('payment_required')
    .optional(),
  onlinePaymentEnabled: z.boolean().default(true).optional(),
  counterPaymentEnabled: z.boolean().default(true).optional(),
  isAcceptingOrders: z.boolean().default(true).optional(),
  adminManagedConfig: z.boolean().optional(),
  printRates: StudioPrintRatesSchema.optional(),
});

export type StudioSettings = z.infer<typeof StudioSettingsSchema>;

export const StudioSlugSchema = z
  .string()
  .min(3)
  .max(64)
  .regex(/^[a-z0-9-]+$/, {
    message: 'Studio slug must consist of lowercase alphanumeric characters and dashes',
  });

export type StudioSlug = z.infer<typeof StudioSlugSchema>;

export const StudioNameSchema = z.string().trim().min(1).max(120);

export type StudioName = z.infer<typeof StudioNameSchema>;

export const PublicPaymentSettingsSchema = z.object({
  enableCounterPayment: z.boolean().default(true),
  enableOnlinePayment: z.boolean().default(false),
  isRazorpayConfirmed: z.boolean().default(false),
});

export type PublicPaymentSettings = z.infer<typeof PublicPaymentSettingsSchema>;

export const ShopPaymentSettingsSchema = PublicPaymentSettingsSchema.extend({
  razorpayKeyId: z.string().trim().min(1).optional(),
});

export type ShopPaymentSettings = z.infer<typeof ShopPaymentSettingsSchema>;

export const StudioOrderPrintLimitSchema = z.object({
  autoPrintMaxPages: z.number().int().min(1).max(500).optional(),
  isAutoPrintEnabled: z.boolean().optional(),
});
export type StudioOrderPrintLimit = z.infer<typeof StudioOrderPrintLimitSchema>;

export const StudioSchema = z.object({
  id: StudioIdSchema,
  slug: StudioSlugSchema,
  name: StudioNameSchema,
  status: StudioStatusSchema,
  tagline: z.string().trim().max(160).optional(),
  address: z.string().trim().max(250).optional(),
  settings: StudioSettingsSchema,
  capabilities: StudioOrderPrintLimitSchema.optional(),
  payment: ShopPaymentSettingsSchema.optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type Studio = z.infer<typeof StudioSchema>;

export const CustomPaperSizeSummarySchema = z.object({
  id: z.string().min(3).max(64),
  name: z.string().trim().min(1).max(64),
  width: z.number().positive().max(2000),
  height: z.number().positive().max(2000),
  unit: z.enum(['mm', 'cm', 'in']),
});
export type CustomPaperSizeSummary = z.infer<typeof CustomPaperSizeSummarySchema>;

export const PaperSizeCapabilityMatrixSchema = z.object({
  supportsBw: z.boolean(),
  supportsColor: z.boolean(),
  supportsDuplex: z.boolean(),
  supportsBwDuplex: z.boolean().optional(),
  supportsColorDuplex: z.boolean().optional(),
  printableMarginsMm: PrintableMarginsMmSchema.optional(),
});
export type PaperSizeCapabilityMatrix = z.infer<typeof PaperSizeCapabilityMatrixSchema>;

export const StudioPublicCapabilitiesSchema = z.object({
  supportsDuplex: z.boolean().default(false),
  supportedDuplexSizes: z.array(z.string()).default([]),
  supportsColor: z.boolean().default(false),
  supportsBlackAndWhite: z.boolean().default(true).optional(),
  supportedPaperSizes: z.array(z.string()).default(['A4']),
  paperSizeCapabilities: z.record(z.string(), PaperSizeCapabilityMatrixSchema).optional(),
  customPaperSizes: z.array(CustomPaperSizeSummarySchema).optional(),
  autoPrintMaxPages: z.number().int().min(1).max(500).optional(),
  isAutoPrintEnabled: z.boolean().optional(),
  supportsAdvancedScaling: z.boolean().optional(),
  supportedScalings: z.array(PrintScalingSchema).optional(),
  printableMarginsMm: PrintableMarginsMmSchema.optional(),
});
export type StudioPublicCapabilities = z.infer<typeof StudioPublicCapabilitiesSchema>;

export const PublicStudioSchema = z.object({
  id: StudioIdSchema,
  slug: StudioSlugSchema,
  name: StudioNameSchema,
  status: StudioStatusSchema,
  currency: z.string().length(3).default('INR'),
  contactPhone: z.string().min(5).max(20).optional(),
  contactEmail: z.string().email().optional(),
  address: z.string().trim().max(250).optional(),
  isAcceptingOrders: z.boolean().default(true).optional(),
  payment: PublicPaymentSettingsSchema.optional(),
  printRates: StudioPrintRatesSchema.optional(),
  capabilities: StudioPublicCapabilitiesSchema.optional(),
});

export type PublicStudio = z.infer<typeof PublicStudioSchema>;
