import { z } from 'zod';
import { CustomPaperSizeSchema } from './document-print.js';
import { ShopLocationSchema, ShopPaymentSettingsSchema } from './shop-onboarding.js';
import { SubscriptionPlanIdSchema, SubscriptionStatusSchema } from './subscription.js';
import { PlatformStudioItemSchema } from './platform-admin.js';

export const PlatformStudioDetailsResponseSchema = z.object({
  studio: PlatformStudioItemSchema.extend({
    tagline: z.string().optional(),
    location: ShopLocationSchema.optional(),
    currency: z.string().default('INR'),
    /**
     * @deprecated Legacy quota field retained for backward schema compatibility; non-enforcing (unbounded capacity).
     */
    maxActivePrinters: z.number().int().optional(),
    autoApproveOrders: z.boolean().default(false),
    payment: ShopPaymentSettingsSchema.optional(),
  }),
  owner: z
    .object({
      id: z.string(),
      name: z.string(),
      email: z.string().email(),
      phone: z.string().optional(),
      status: z.string(),
      createdAt: z.string(),
    })
    .nullable(),
  printers: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      driverName: z.string(),
      role: z.string(),
      isColorSupported: z.boolean(),
      supportedPaperSizes: z.array(z.string()),
      duplexSupport: z.string().optional(),
      supportedDuplexSizes: z.array(z.string()).optional(),
      capabilityProvenance: z.string().optional(),
      isEnabled: z.boolean().optional(),
      status: z.string(),
      isDefaultOsPrinter: z.boolean(),
      lastSeenAt: z.string(),
      customPaperSizes: z.array(CustomPaperSizeSchema).optional(),
    })
  ),
  devices: z.array(
    z.object({
      deviceId: z.string(),
      hostname: z.string(),
      osPlatform: z.string(),
      agentVersion: z.string(),
      status: z.string(),
      lastHeartbeatAt: z.string(),
      createdAt: z.string(),
    })
  ),
  subscription: z
    .object({
      plan: SubscriptionPlanIdSchema,
      status: SubscriptionStatusSchema,
      startsAt: z.string().optional(),
      expiresAt: z.string().optional(),
    })
    .nullable()
    .optional(),
  printStats: z
    .object({
      totalCompletedPrints: z.number().int().nonnegative(),
      colorPrints: z.number().int().nonnegative(),
      bwPrints: z.number().int().nonnegative(),
      totalPagesPrinted: z.number().int().nonnegative().optional(),
      singleSidedPrints: z.number().int().nonnegative().optional(),
      duplexPrints: z.number().int().nonnegative().optional(),
      totalChargesMinor: z.number().int().nonnegative().optional(),
      totalPaidMinor: z.number().int().nonnegative().optional(),
      pendingPaymentMinor: z.number().int().nonnegative().optional(),
    })
    .optional(),
});
export type PlatformStudioDetailsResponse = z.infer<typeof PlatformStudioDetailsResponseSchema>;
