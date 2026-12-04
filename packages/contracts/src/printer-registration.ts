import { z } from 'zod';
import { PaperSizeSchema } from './document-print.js';
import {
  DiscoveredPrinterSchema,
  DuplexSupportSchema,
  PrinterHardwareTelemetrySchema,
  PrinterIdSchema,
  PrinterPrintModeSchema,
  PrinterRoleSchema,
  PrinterStatusSchema,
} from './printer-core.js';
import { PrinterAssignmentTypeSchema, PrinterConfigLockSchema } from './printer-lock.js';
import { StudioIdSchema } from './tenant.js';

export const AgentRegisterPrintersRequestSchema = z.object({
  printers: z.array(DiscoveredPrinterSchema).min(1),
});
export type AgentRegisterPrintersRequest = z.infer<typeof AgentRegisterPrintersRequestSchema>;

export const AgentRegisteredPrinterItemSchema = z.object({
  id: PrinterIdSchema,
  name: z.string().trim().min(1).max(120),
  driverName: z.string().trim().min(1).max(160),
  manufacturer: z.string().trim().max(120).optional(),
  model: z.string().trim().max(120).optional(),
  portName: z.string().trim().max(120).optional(),
  role: PrinterRoleSchema,
  printMode: PrinterPrintModeSchema.optional(),
  status: PrinterStatusSchema,
  isEnabled: z.boolean(),
  isOsInstalled: z.boolean(),
  isColorSupported: z.boolean(),
  duplexSupport: DuplexSupportSchema,
  supportedPaperSizes: z.array(PaperSizeSchema).min(1),
  isDefaultOsPrinter: z.boolean(),
  deviceId: z.string().trim().min(3).max(64).optional(),
  isOwnedByCurrentDevice: z.boolean(),
  assignmentType: PrinterAssignmentTypeSchema,
  configLock: PrinterConfigLockSchema.optional(),
  telemetry: PrinterHardwareTelemetrySchema.optional(),
  lastSeenAt: z.string().datetime(),
});
export type AgentRegisteredPrinterItem = z.infer<typeof AgentRegisteredPrinterItemSchema>;

export const AgentRegisteredPrintersResponseSchema = z.object({
  deviceId: z.string().trim().min(1),
  studioId: StudioIdSchema,
  printers: z.array(AgentRegisteredPrinterItemSchema),
});
export type AgentRegisteredPrintersResponse = z.infer<typeof AgentRegisteredPrintersResponseSchema>;
