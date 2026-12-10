import { z } from 'zod';

export const ORDER_AUDIT_ACTIONS = {
  HANDOVER_CONFIRMED: 'handover_confirmed',
  UNPAID_PRINT_OVERRIDE: 'unpaid_print_override',
  PAYMENT_REFUNDED: 'payment_refunded',
  PRINT_RETRY: 'print_retry',
  DOCUMENT_PURGED: 'document_purged',
  DOCUMENT_EXPIRED_DELETED: 'document_expired_deleted',
  DOCUMENT_EXPIRED: 'document_expired',
} as const;

export const OrderPrintJobSummarySchema = z.object({
  totalJobs: z.number().int().nonnegative(),
  pendingCount: z.number().int().nonnegative(),
  processingCount: z.number().int().nonnegative(),
  completedCount: z.number().int().nonnegative(),
  failedCount: z.number().int().nonnegative(),
  stalledCount: z.number().int().nonnegative(),
});
export type OrderPrintJobSummary = z.infer<typeof OrderPrintJobSummarySchema>;
