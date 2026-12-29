import { z } from 'zod';
import { StudioIdSchema } from './tenant.js';
import { OrderPaymentStatusSchema } from './payment.js';

/**
 * Built-in seed plan IDs and dynamic plan identifier schema (Option A).
 * Feature parity is 100% across all tiers; pricing and duration come from `subscription_plans`.
 */
export const SubscriptionPlanIds = ['free', 'quarterly', 'half_yearly', 'yearly'] as const;
export type BuiltInSubscriptionPlanId = (typeof SubscriptionPlanIds)[number];
export const SubscriptionPlanIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9_-]+$/i, 'Plan ID must be alphanumeric');
export type SubscriptionPlanId = z.infer<typeof SubscriptionPlanIdSchema>;

/**
 * Default seed duration mapping used for initial catalog seeding / legacy fallbacks.
 */
export const PLAN_DURATIONS_DAYS: Readonly<Record<BuiltInSubscriptionPlanId, number>> =
  Object.freeze({
    free: 30,
    quarterly: 90,
    half_yearly: 180,
    yearly: 365,
  });

/**
 * Approved subscription status (Decision 2: Zero-Day Grace Period).
 * Exactly two states: active or expired. No grace period.
 */
export const SubscriptionStatuses = ['active', 'expired'] as const;
export const SubscriptionStatusSchema = z.enum(SubscriptionStatuses);
export type SubscriptionStatus = z.infer<typeof SubscriptionStatusSchema>;

/**
 * Persistent studio subscription record contract.
 */
export const StudioSubscriptionRecordSchema = z.object({
  studioId: StudioIdSchema,
  plan: SubscriptionPlanIdSchema,
  status: SubscriptionStatusSchema,
  startsAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type StudioSubscriptionRecord = z.infer<typeof StudioSubscriptionRecordSchema>;

/**
 * Pure entitlement decision reason codes (Decision 4: Honor Paid Orders).
 */
export const OrderEntitlementReasonCodes = [
  'PAID_BEFORE_EXPIRY',
  'ORDER_NOT_PAID',
  'MISSING_PAYMENT_TIMESTAMP',
  'INVALID_PAYMENT_TIMESTAMP',
  'PAID_AFTER_EXPIRY',
] as const;
export const OrderEntitlementReasonCodeSchema = z.enum(OrderEntitlementReasonCodes);
export type OrderEntitlementReasonCode = z.infer<typeof OrderEntitlementReasonCodeSchema>;

/**
 * Evaluation payload for paid order fulfillment entitlement.
 */
export const OrderEntitlementEvaluationSchema = z.object({
  orderId: z.string().min(1),
  paymentStatus: OrderPaymentStatusSchema,
  paymentCapturedAt: z.string().datetime().optional().nullable(),
  subscriptionExpiresAt: z.string().datetime(),
});
export type OrderEntitlementEvaluation = z.infer<typeof OrderEntitlementEvaluationSchema>;

/**
 * Result contract of pure paid-order entitlement evaluation.
 */
export const OrderEntitlementResultSchema = z.object({
  allowed: z.boolean(),
  reason: OrderEntitlementReasonCodeSchema,
  evaluatedAt: z.string().datetime(),
});
export type OrderEntitlementResult = z.infer<typeof OrderEntitlementResultSchema>;

/**
 * Default seed pricing in paise (minor currency) used for catalog initialization.
 */
export const DEFAULT_PLAN_PRICES_PAISE: Readonly<Record<BuiltInSubscriptionPlanId, number>> =
  Object.freeze({
    free: 0,
    quarterly: 99900,
    half_yearly: 179900,
    yearly: 299900,
  });

/**
 * Subscription order record for gateway renewal tracking (with price & duration snapshots).
 */
export const SubscriptionOrderRecordSchema = z.object({
  subscriptionOrderId: z.string().min(1),
  studioId: StudioIdSchema,
  plan: SubscriptionPlanIdSchema,
  planName: z.string().trim().min(1).max(100).optional(),
  durationDays: z.number().int().positive(),
  amountMinor: z.number().int().nonnegative(),
  currency: z.literal('INR'),
  gatewayOrderId: z.string().min(1),
  gatewayPaymentId: z.string().optional(),
  status: z.enum(['CREATED', 'PAID', 'FAILED']),
  capturedAt: z.string().datetime().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type SubscriptionOrderRecord = z.infer<typeof SubscriptionOrderRecordSchema>;

export const CreateSubscriptionOrderRequestSchema = z.object({
  plan: SubscriptionPlanIdSchema,
});
export type CreateSubscriptionOrderRequest = z.infer<typeof CreateSubscriptionOrderRequestSchema>;

/**
 * Subscription Plan Catalog & Management (Dynamic Plan Designer SSOT)
 */
export const SubscriptionPlanCategorySchema = z.enum(['free', 'paid']);
export type SubscriptionPlanCategory = z.infer<typeof SubscriptionPlanCategorySchema>;

export const SubscriptionPlanDefinitionSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().trim().min(1).max(100),
  durationDays: z.number().int().positive().max(3650),
  priceRupees: z.number().int().nonnegative().max(1000000),
  category: SubscriptionPlanCategorySchema,
  intervalMonths: z.number().int().positive().max(120).optional(),
  isActive: z.boolean().default(true),
  description: z.string().trim().max(300).optional(),
  createdAt: z.string().datetime().optional(),
  updatedAt: z.string().datetime().optional(),
});
export type SubscriptionPlanDefinition = z.infer<typeof SubscriptionPlanDefinitionSchema>;

export const SubscriptionPlansResponseSchema = z.object({
  plans: z.array(SubscriptionPlanDefinitionSchema),
});
export type SubscriptionPlansResponse = z.infer<typeof SubscriptionPlansResponseSchema>;

export const SubscriptionPlanMutationResponseSchema = z.object({
  plan: SubscriptionPlanDefinitionSchema,
});
export type SubscriptionPlanMutationResponse = z.infer<
  typeof SubscriptionPlanMutationResponseSchema
>;

export const DeleteSubscriptionPlanResponseSchema = z.object({
  success: z.boolean(),
  deletedId: z.string().min(1),
});
export type DeleteSubscriptionPlanResponse = z.infer<typeof DeleteSubscriptionPlanResponseSchema>;

export const SubscriptionNotificationResponseSchema = z.object({
  success: z.boolean(),
  delivered: z.boolean().optional(),
  recipientEmail: z.string().email().optional(),
  studioId: StudioIdSchema.optional(),
  type: z.enum(['expiry_reminder', 'plan_update', 'custom']).optional(),
  message: z.string(),
});
export type SubscriptionNotificationResponse = z.infer<
  typeof SubscriptionNotificationResponseSchema
>;

export const CreateSubscriptionPlanRequestSchema = z.object({
  id: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[a-z0-9_-]+$/i, 'Plan ID must be alphanumeric'),
  name: z.string().trim().min(1).max(100),
  durationDays: z.coerce.number().int().positive().max(3650),
  priceRupees: z.coerce.number().int().nonnegative().max(1000000),
  category: SubscriptionPlanCategorySchema,
  intervalMonths: z.coerce.number().int().positive().max(120).optional(),
  isActive: z.boolean().default(true).optional(),
  description: z.string().trim().max(300).optional(),
});
export type CreateSubscriptionPlanRequest = z.infer<typeof CreateSubscriptionPlanRequestSchema>;

export const UpdateSubscriptionPlanRequestSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  durationDays: z.coerce.number().int().positive().max(3650).optional(),
  priceRupees: z.coerce.number().int().nonnegative().max(1000000).optional(),
  category: SubscriptionPlanCategorySchema.optional(),
  intervalMonths: z.coerce.number().int().positive().max(120).optional(),
  isActive: z.boolean().optional(),
  description: z.string().trim().max(300).optional(),
});
export type UpdateSubscriptionPlanRequest = z.infer<typeof UpdateSubscriptionPlanRequestSchema>;

export const SubscriptionNotificationRequestSchema = z.object({
  type: z.enum(['expiry_reminder', 'plan_update', 'custom']).default('expiry_reminder'),
  message: z.string().trim().max(500).optional(),
});
export type SubscriptionNotificationRequest = z.infer<typeof SubscriptionNotificationRequestSchema>;

export const VerifySubscriptionPaymentRequestSchema = z.object({
  gatewayOrderId: z.string().min(1),
  gatewayPaymentId: z.string().min(1),
  gatewaySignature: z.string().min(1),
});
export type VerifySubscriptionPaymentRequest = z.infer<
  typeof VerifySubscriptionPaymentRequestSchema
>;

export const StudioSubscriptionResponseSchema = z.object({
  subscription: StudioSubscriptionRecordSchema.nullable(),
});
export type StudioSubscriptionResponse = z.infer<typeof StudioSubscriptionResponseSchema>;

export const ActivateStudioTrialResponseSchema = z.object({
  subscription: StudioSubscriptionRecordSchema,
});
export type ActivateStudioTrialResponse = z.infer<typeof ActivateStudioTrialResponseSchema>;

export const CreateSubscriptionOrderResponseSchema = z.object({
  subscriptionOrderId: z.string().min(1),
  gatewayOrderId: z.string().min(1),
  amountMinor: z.number().int().positive(),
  currency: z.literal('INR'),
  keyId: z.string().min(1),
  plan: SubscriptionPlanIdSchema,
  durationDays: z.number().int().positive(),
});
export type CreateSubscriptionOrderResponse = z.infer<typeof CreateSubscriptionOrderResponseSchema>;

export const VerifySubscriptionPaymentResponseSchema = z.object({
  success: z.boolean().optional(),
  status: z.literal('PAID').optional(),
  subscription: StudioSubscriptionRecordSchema.nullable(),
});
export type VerifySubscriptionPaymentResponse = z.infer<
  typeof VerifySubscriptionPaymentResponseSchema
>;
