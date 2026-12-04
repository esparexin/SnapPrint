import { z } from 'zod';

export const OrderPrintJobSummarySchema = z.object({
  totalJobs: z.number().int().nonnegative(),
  pendingCount: z.number().int().nonnegative(),
  processingCount: z.number().int().nonnegative(),
  completedCount: z.number().int().nonnegative(),
  failedCount: z.number().int().nonnegative(),
  stalledCount: z.number().int().nonnegative(),
});
export type OrderPrintJobSummary = z.infer<typeof OrderPrintJobSummarySchema>;
