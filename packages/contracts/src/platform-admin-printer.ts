import { z } from 'zod';
import { CustomPaperSizeSchema, PaperSizeSchema } from './document-print.js';
import {
  CapabilityProvenanceSchema,
  DuplexSupportSchema,
  PrinterIdSchema,
  PrinterPrintModeSchema,
  PrinterRoleSchema,
  PrinterStatusSchema,
} from './printer.js';
import { StudioIdSchema, StudioPrintRatesSchema, StudioStatusSchema } from './tenant.js';
import { PrinterAssignmentTypeSchema, PrinterConfigLockSchema } from './printer-lock.js';
export {
  PrinterAssignmentTypeSchema,
  PrinterConfigLockSchema,
  type PrinterAssignmentType,
  type PrinterConfigLock,
} from './printer-lock.js';

export const UpdateCustomPaperSizeRequestSchema = z.object({
  name: z.string().trim().min(1).max(64).optional(),
  width: z.coerce.number().positive().max(2000).optional(),
  height: z.coerce.number().positive().max(2000).optional(),
  unit: z.enum(['mm', 'cm', 'in']).optional(),
  isEnabled: z.boolean().optional(),
});
export type UpdateCustomPaperSizeRequest = z.infer<typeof UpdateCustomPaperSizeRequestSchema>;

export const AdminCreatePrinterRequestSchema = z.object({
  name: z.string().trim().min(1).max(120),
  driverName: z.string().trim().min(1).max(160).optional(),
  role: PrinterRoleSchema.default('backup'),
  isColorSupported: z.boolean().default(false),
  printMode: PrinterPrintModeSchema.optional(),
  duplexSupport: DuplexSupportSchema.default('unsupported'),
  supportedPaperSizes: z.array(PaperSizeSchema).min(1).default(['A4']),
  supportedDuplexSizes: z.array(PaperSizeSchema).default([]),
  isEnabled: z.boolean().default(true),
  deviceId: z.string().trim().min(3).max(64).optional(),
  printRates: StudioPrintRatesSchema.optional(),
});
export type AdminCreatePrinterRequest = z.input<typeof AdminCreatePrinterRequestSchema>;

export const AdminUpdatePrinterRequestSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  driverName: z.string().trim().min(1).max(160).optional(),
  role: PrinterRoleSchema.optional(),
  isEnabled: z.boolean().optional(),
  isColorSupported: z.boolean().optional(),
  printMode: PrinterPrintModeSchema.optional(),
  duplexSupport: DuplexSupportSchema.optional(),
  supportedPaperSizes: z.array(PaperSizeSchema).min(1).optional(),
  supportedDuplexSizes: z.array(PaperSizeSchema).optional(),
  printRates: StudioPrintRatesSchema.optional(),
});
export type AdminUpdatePrinterRequest = z.infer<typeof AdminUpdatePrinterRequestSchema>;

export const AdminPrinterConfigItemSchema = z.object({
  id: PrinterIdSchema,
  studioId: StudioIdSchema,
  deviceId: z.string().optional(),
  name: z.string(),
  driverName: z.string(),
  role: PrinterRoleSchema,
  isColorSupported: z.boolean(),
  printMode: PrinterPrintModeSchema.default('bw_only'),
  supportedPaperSizes: z.array(PaperSizeSchema),
  duplexSupport: DuplexSupportSchema,
  supportedDuplexSizes: z.array(PaperSizeSchema),
  capabilityProvenance: CapabilityProvenanceSchema,
  status: PrinterStatusSchema,
  isDefaultOsPrinter: z.boolean(),
  isEnabled: z.boolean().default(true),
  assignmentType: PrinterAssignmentTypeSchema.default('agent_discovered'),
  configLock: PrinterConfigLockSchema.optional(),
  printRates: StudioPrintRatesSchema.optional(),
  customPaperSizes: z.array(CustomPaperSizeSchema).default([]),
  lastSeenAt: z.string().datetime(),
});
export type AdminPrinterConfigItem = z.infer<typeof AdminPrinterConfigItemSchema>;

export const AdminStudioPrintersResponseSchema = z.object({
  studio: z.object({
    id: StudioIdSchema,
    slug: z.string(),
    name: z.string(),
    status: StudioStatusSchema,
    currency: z.string().default('INR'),
    /**
     * @deprecated Legacy quota field retained for backward schema compatibility; non-enforcing (unbounded capacity).
     */
    maxActivePrinters: z.number().int().optional(),
    autoApproveOrders: z.boolean().default(false),
    isAcceptingOrders: z.boolean().default(true),
    adminManagedConfig: z.boolean().default(false),
    printRates: StudioPrintRatesSchema.optional(),
  }),
  allowance: z.object({
    registeredCount: z.number().int().nonnegative(),
    activeCount: z.number().int().nonnegative(),
    /** @deprecated Legacy quota field; always undefined because printer capacity is unbounded. */
    maxActivePrinters: z.number().int().optional(),
    /** @deprecated Legacy remaining-capacity field; always undefined because printer capacity is unbounded. */
    remainingActiveCapacity: z.number().int().optional(),
    isLimitReached: z.boolean(),
  }),
  printers: z.array(AdminPrinterConfigItemSchema),
  devices: z.array(
    z.object({
      deviceId: z.string(),
      hostname: z.string(),
      osPlatform: z.string(),
      agentVersion: z.string(),
      status: z.string(),
      isOnline: z.boolean(),
      lastHeartbeatAt: z.string().datetime(),
    })
  ),
});
export type AdminStudioPrintersResponse = z.infer<typeof AdminStudioPrintersResponseSchema>;

export const AdminStudioPrintReportSummarySchema = z.object({
  studioId: StudioIdSchema,
  currency: z.string().default('INR'),
  jobs: z.object({
    total: z.number().int().nonnegative(),
    completed: z.number().int().nonnegative(),
    failed: z.number().int().nonnegative(),
    pending: z.number().int().nonnegative(),
    processing: z.number().int().nonnegative(),
    stalled: z.number().int().nonnegative(),
  }),
  pages: z.object({
    totalPagesPrinted: z.number().int().nonnegative(),
    totalSheets: z.number().int().nonnegative(),
    bwPages: z.number().int().nonnegative(),
    colorPages: z.number().int().nonnegative(),
    singleSidedPages: z.number().int().nonnegative(),
    duplexSheets: z.number().int().nonnegative(),
    bwJobs: z.number().int().nonnegative(),
    colorJobs: z.number().int().nonnegative(),
    singleSidedJobs: z.number().int().nonnegative(),
    duplexJobs: z.number().int().nonnegative(),
  }),
  financials: z.object({
    totalOrdersCount: z.number().int().nonnegative(),
    cancelledOrdersCount: z.number().int().nonnegative(),
    totalChargesMinor: z.number().int().nonnegative(),
    totalPaidMinor: z.number().int().nonnegative(),
    pendingPaymentsMinor: z.number().int().nonnegative(),
    refundedMinor: z.number().int().nonnegative(),
  }),
  byPrinter: z.array(
    z.object({
      printerId: z.string(),
      printerName: z.string(),
      jobsCount: z.number().int().nonnegative(),
      completedJobsCount: z.number().int().nonnegative(),
      pagesPrinted: z.number().int().nonnegative(),
      bwJobs: z.number().int().nonnegative(),
      colorJobs: z.number().int().nonnegative(),
    })
  ),
  byPaperSize: z.array(
    z.object({
      paperSize: z.string(),
      label: z.string(),
      jobsCount: z.number().int().nonnegative(),
      pagesPrinted: z.number().int().nonnegative(),
      sheetsCount: z.number().int().nonnegative(),
      revenueMinor: z.number().int().nonnegative(),
    })
  ),
});
export type AdminStudioPrintReportSummary = z.infer<typeof AdminStudioPrintReportSummarySchema>;

export const AdminStudioPrintSettingsRequestSchema = z.object({
  /**
   * @deprecated Legacy quota field accepted as a non-enforcing no-op for backward compatibility.
   * Not persisted or enforced; printer capacity is unbounded across all plans.
   */
  maxActivePrinters: z.number().int().min(1).nullable().optional(),
  autoApproveOrders: z.boolean().optional(),
  isAcceptingOrders: z.boolean().optional(),
  adminManagedConfig: z.boolean().optional(),
  printRates: StudioPrintRatesSchema.optional(),
});
export type AdminStudioPrintSettingsRequest = z.infer<typeof AdminStudioPrintSettingsRequestSchema>;

export const AdminStudioOrdersReportQuerySchema = z.object({
  status: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20).optional(),
  skip: z.coerce.number().int().nonnegative().default(0).optional(),
});
export type AdminStudioOrdersReportQuery = z.infer<typeof AdminStudioOrdersReportQuerySchema>;

export const AdminStudioJobsReportQuerySchema = z.object({
  printerId: z.string().optional(),
  status: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20).optional(),
  skip: z.coerce.number().int().nonnegative().default(0).optional(),
});
export type AdminStudioJobsReportQuery = z.infer<typeof AdminStudioJobsReportQuerySchema>;
