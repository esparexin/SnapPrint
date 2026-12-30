import { z } from 'zod';
import { AdminSearchQuerySchema } from './pagination.js';
import { OrderStatusSchema } from './document-print.js';
import { OrderPaymentStatusSchema } from './payment.js';
import { PrintJobRecordSchema, PrintJobStatusSchema } from './printer-agent.js';
import { StudioIdSchema } from './tenant.js';

export const PrintQueueJobItemSchema = PrintJobRecordSchema.extend({
  orderNumber: z.string().trim().min(3).max(32),
  customerName: z.string().trim().max(100).optional(),
  paymentStatus: OrderPaymentStatusSchema,
  orderStatus: OrderStatusSchema,
  updatedAt: z.string().datetime(),
});
export type PrintQueueJobItem = z.infer<typeof PrintQueueJobItemSchema>;

export const StudioPrintJobsFilterSchema = z.union([
  PrintJobStatusSchema,
  z.literal('active'),
  z.literal('all'),
]);
export type StudioPrintJobsFilter = z.infer<typeof StudioPrintJobsFilterSchema>;

export const StudioPrintJobsQuerySchema = z.object({
  status: StudioPrintJobsFilterSchema.optional(),
  search: AdminSearchQuerySchema.optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
  skip: z.coerce.number().int().nonnegative().optional(),
});
export type StudioPrintJobsQuery = z.infer<typeof StudioPrintJobsQuerySchema>;

export const StudioPrintJobsResponseSchema = z.object({
  jobs: z.array(PrintQueueJobItemSchema),
  totalCount: z.number().int().nonnegative(),
  limit: z.number().int().positive(),
  skip: z.number().int().nonnegative(),
});
export type StudioPrintJobsResponse = z.infer<typeof StudioPrintJobsResponseSchema>;

export const AgentQueueOrderAlertSchema = z.object({
  orderId: z.string().min(3).max(128),
  orderNumber: z.string().trim().min(3).max(32),
  customerName: z.string().trim().max(100).optional(),
  totalAmountMinor: z.number().int().nonnegative(),
  paymentStatus: OrderPaymentStatusSchema,
  status: OrderStatusSchema,
  filenameSummary: z.string().trim().min(1).max(256),
  createdAt: z.string().datetime(),
});
export type AgentQueueOrderAlert = z.infer<typeof AgentQueueOrderAlertSchema>;

export const AgentQueueSummarySchema = z.object({
  activePrintCount: z.number().int().nonnegative(),
  unpaidOrderCount: z.number().int().nonnegative(),
});
export type AgentQueueSummary = z.infer<typeof AgentQueueSummarySchema>;

export const AgentQueueResponseSchema = z.object({
  jobs: z.array(PrintQueueJobItemSchema),
  recentOrders: z.array(AgentQueueOrderAlertSchema),
  summary: AgentQueueSummarySchema,
  serverTime: z.string().datetime(),
});
export type AgentQueueResponse = z.infer<typeof AgentQueueResponseSchema>;

export const StudioRealtimeEventTypeSchema = z.enum([
  'connected',
  'order.created',
  'order.payment_paid',
  'order.status_changed',
  'print_job.updated',
  'printer.status_changed',
]);
export type StudioRealtimeEventType = z.infer<typeof StudioRealtimeEventTypeSchema>;

export const StudioRealtimeEventSchema = z.object({
  eventId: z.string().min(1).max(128),
  type: StudioRealtimeEventTypeSchema,
  studioId: StudioIdSchema,
  orderId: z.string().min(1).max(128).optional(),
  orderNumber: z.string().min(1).max(32).optional(),
  jobId: z.string().min(1).max(64).optional(),
  printerId: z.string().min(1).max(64).optional(),
  paymentStatus: OrderPaymentStatusSchema.optional(),
  orderStatus: OrderStatusSchema.optional(),
  jobStatus: PrintJobStatusSchema.optional(),
  timestamp: z.string().datetime(),
});
export type StudioRealtimeEvent = z.infer<typeof StudioRealtimeEventSchema>;
