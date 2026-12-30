import { z } from 'zod';
import { DocumentDeletionReasonSchema, DocumentDeletionStatusSchema } from './assets.js';
import { AdminSearchQuerySchema } from './pagination.js';
import { OptionalIndianMobile10Schema } from './phone.js';
import { StudioIdSchema } from './tenant.js';
import { OrderPaymentStatusSchema } from './payment.js';
import { OrderPrintJobSummarySchema } from './order-print-summary.js';
import {
  ColorModeSchema,
  ColorModes,
  CustomPaperUnitSchema,
  MIN_PRINT_SCALING_AGENT_VERSION,
  PaperSizeSchema,
  PaperSizes,
  PagesPerSheetOptions,
  PagesPerSheetSchema,
  PricingTierBreakdownSchema,
  PrintableMarginsMmSchema,
  PrintOrientationSchema,
  PrintOrientations,
  PrintScalingSchema,
  PrintScalings,
  PrintSidesSchema,
  PrintSides,
  STANDARD_PAPER_CATALOGUE,
  StandardPaperSizes,
} from './print-options.js';
import { SmartPaperLayoutSchema, SmartPaperLayoutSnapshotSchema } from './smart-paper.js';

export {
  ColorModeSchema,
  ColorModes,
  CustomPaperUnitSchema,
  MIN_PRINT_SCALING_AGENT_VERSION,
  PaperSizeSchema,
  PaperSizes,
  PagesPerSheetOptions,
  PagesPerSheetSchema,
  PricingTierBreakdownSchema,
  PrintableMarginsMmSchema,
  PrintOrientationSchema,
  PrintOrientations,
  PrintScalingSchema,
  PrintScalings,
  PrintSides,
  PrintSidesSchema,
  STANDARD_PAPER_CATALOGUE,
  StandardPaperSizes,
};
export type {
  ColorMode,
  CustomPaperUnit,
  PaperSize,
  PagesPerSheet,
  PrintableMarginsMm,
  PrintOrientation,
  PrintScaling,
  StandardPaperSizeDefinition,
} from './print-options.js';

export const CustomPaperSizeSchema = z.object({
  id: z.string().min(3).max(64),
  studioId: StudioIdSchema,
  printerId: z.string().min(3).max(64),
  name: z.string().trim().min(1).max(64),
  width: z.number().positive().max(2000),
  height: z.number().positive().max(2000),
  unit: CustomPaperUnitSchema,
  isEnabled: z.boolean().default(true),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type CustomPaperSize = z.infer<typeof CustomPaperSizeSchema>;

export const CreateCustomPaperSizeRequestSchema = z.object({
  printerId: z.string().min(3).max(64),
  name: z.string().trim().min(1).max(64),
  width: z.coerce.number().positive().max(2000),
  height: z.coerce.number().positive().max(2000),
  unit: CustomPaperUnitSchema,
  isEnabled: z.boolean().default(true).optional(),
});
export type CreateCustomPaperSizeRequest = z.infer<typeof CreateCustomPaperSizeRequestSchema>;

export const DocumentPrintConfigSchema = z.object({
  assetId: z.string().min(16).max(128),
  paperSize: PaperSizeSchema.default('A4'),
  colorMode: ColorModeSchema.default('black_and_white'),
  sides: PrintSidesSchema.default('single_sided'),
  orientation: PrintOrientationSchema.default('portrait'),
  scaling: PrintScalingSchema.default('fit_to_page'),
  pageSelection: z.string().trim().min(1).max(200).default('all'),
  pagesPerSheet: PagesPerSheetSchema.optional(),
  copies: z.number().int().min(1).max(100).default(1),
});
export type DocumentPrintConfig = z.infer<typeof DocumentPrintConfigSchema>;

export const QuoteRequestSchema = z.object({
  items: z.array(DocumentPrintConfigSchema).min(1).max(50),
  smartPaperLayout: SmartPaperLayoutSchema.optional(),
});
export type QuoteRequest = z.infer<typeof QuoteRequestSchema>;

export const QuoteItemBreakdownSchema = z.object({
  itemId: z.string().min(1).max(128).optional(),
  assetId: z.string(),
  filename: z.string(),
  paperSize: PaperSizeSchema,
  colorMode: ColorModeSchema,
  sides: PrintSidesSchema,
  orientation: PrintOrientationSchema,
  scaling: PrintScalingSchema,
  pageSelection: z.string(),
  pagesPerSheet: PagesPerSheetSchema.optional(),
  copies: z.number().int().positive(),
  documentPageCount: z.number().int().positive(),
  selectedPagesCount: z.number().int().positive(),
  sheetsCount: z.number().int().positive(),
  unitPriceMinor: z.number().int().nonnegative(),
  subtotalMinor: z.number().int().nonnegative(),
  printerId: z.string().optional(),
  printerName: z.string().optional(),
  paperSizeLabel: z.string().optional(),
  smartPaperLayoutHash: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
  outputHashSha256: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
  uploadedAt: z.string().datetime().optional(),
  expiresAt: z.string().datetime().optional(),
  deletionStatus: DocumentDeletionStatusSchema.optional(),
  deletionReason: DocumentDeletionReasonSchema.optional(),
  isDeleted: z.boolean().optional(),
  deletedAt: z.string().datetime().optional(),
});
export type QuoteItemBreakdown = z.infer<typeof QuoteItemBreakdownSchema>;

export const QuoteResponseSchema = z.object({
  items: z.array(QuoteItemBreakdownSchema),
  totalSheets: z.number().int().nonnegative(),
  totalAmountMinor: z.number().int().nonnegative(),
  currency: z.literal('INR'),
  calculatedAt: z.string().datetime(),
  pricingBreakdown: z.array(PricingTierBreakdownSchema).optional(),
  smartPaperLayout: SmartPaperLayoutSnapshotSchema.optional(),
});
export type QuoteResponse = z.infer<typeof QuoteResponseSchema>;

export const OrderStatuses = [
  'submitted',
  'processing',
  'ready',
  'completed',
  'cancelled',
] as const;
export const OrderStatusSchema = z.enum(OrderStatuses);
export type OrderStatus = z.infer<typeof OrderStatusSchema>;

export const OrderSubmissionRequestSchema = z.object({
  idempotencyKey: z.string().min(8).max(64),
  customerName: z.string().trim().min(1).max(100).optional(),
  customerPhone: OptionalIndianMobile10Schema,
  notes: z.string().max(500).optional(),
  items: z.array(DocumentPrintConfigSchema).min(1).max(50),
  smartPaperLayout: SmartPaperLayoutSchema.optional(),
});
export type OrderSubmissionRequest = z.infer<typeof OrderSubmissionRequestSchema>;

export const OrderAuditEventSchema = z.object({
  eventId: z.string().min(1).max(128),
  fromStatus: OrderStatusSchema,
  toStatus: OrderStatusSchema,
  operatorUserId: z.string().min(1).max(128).optional(),
  operatorName: z.string().optional(),
  timestamp: z.string().datetime(),
  reason: z.string().max(500).optional(),
  action: z.string().max(64).optional(),
  assetId: z.string().max(128).optional(),
});
export type OrderAuditEvent = z.infer<typeof OrderAuditEventSchema>;

export const OrderRecordSchema = z.object({
  orderId: z.string().min(16).max(128),
  orderNumber: z.string().min(3).max(32),
  studioId: StudioIdSchema,
  sessionId: z.string().min(16).max(128),
  idempotencyKey: z.string().min(8).max(64),
  customerName: z.string().optional(),
  customerPhone: z.string().optional(),
  notes: z.string().optional(),
  items: z.array(QuoteItemBreakdownSchema),
  totalSheets: z.number().int().nonnegative(),
  totalAmountMinor: z.number().int().nonnegative(),
  currency: z.literal('INR'),
  status: OrderStatusSchema,
  paidAmountMinor: z.number().int().nonnegative().default(0).optional(),
  paymentStatus: OrderPaymentStatusSchema.default('UNPAID').optional(),
  printJobSummary: OrderPrintJobSummarySchema.optional(),
  pricingBreakdown: z.array(PricingTierBreakdownSchema).optional(),
  smartPaperLayout: SmartPaperLayoutSnapshotSchema.optional(),
  events: z.array(OrderAuditEventSchema).default([]),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type OrderRecord = z.infer<typeof OrderRecordSchema>;
export type OrderRecordInput = z.input<typeof OrderRecordSchema>;

export const OrderStatusUpdateRequestSchema = z.object({
  status: OrderStatusSchema,
  notes: z.string().max(500).optional(),
  confirmedHandover: z.boolean().optional(),
  confirmUnpaidPrint: z.boolean().optional(),
});
export type OrderStatusUpdateRequest = z.infer<typeof OrderStatusUpdateRequestSchema>;

export const DocumentDeletionResponseSchema = z.object({
  success: z.boolean(),
  orderId: z.string(),
  assetId: z.string(),
  deletedAt: z.string().datetime(),
});
export type DocumentDeletionResponse = z.infer<typeof DocumentDeletionResponseSchema>;

export const OrderCancellationRequestSchema = z.object({ reason: z.string().min(1).max(500) });
export type OrderCancellationRequest = z.infer<typeof OrderCancellationRequestSchema>;

export const OrderQueueFilterSchema = z.union([OrderStatusSchema, z.literal('open')]);
export type OrderQueueFilter = z.infer<typeof OrderQueueFilterSchema>;

export const OrderListQuerySchema = z.object({
  status: OrderQueueFilterSchema.optional(),
  search: AdminSearchQuerySchema.optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
  skip: z.coerce.number().int().nonnegative().optional(),
});
export type OrderListQuery = z.infer<typeof OrderListQuerySchema>;

export const OrderListResponseSchema = z.object({
  orders: z.array(OrderRecordSchema),
  totalCount: z.number().int().nonnegative(),
  limit: z.number().int().positive().optional(),
  skip: z.number().int().nonnegative().optional(),
  serverTime: z.string().datetime().optional(),
});
export type OrderListResponse = z.infer<typeof OrderListResponseSchema>;
