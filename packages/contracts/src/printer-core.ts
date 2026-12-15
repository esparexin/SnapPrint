import { z } from 'zod';
import { FirstPrintClearTargetSchema, StudioIdSchema, StudioPrintRatesSchema } from './tenant.js';
import { PaperSizeSchema, PrintableMarginsMmSchema } from './print-options.js';

export const PrinterAssignmentTypeSchema = z.enum(['agent_discovered', 'admin_assigned']);
export type PrinterAssignmentType = z.infer<typeof PrinterAssignmentTypeSchema>;

export const PrinterIdSchema = z
  .string()
  .trim()
  .min(3)
  .max(64)
  .regex(/^[a-zA-Z0-9_-]+$/, {
    message: 'PrinterId must contain only alphanumeric characters, dashes, or underscores',
  });
export type PrinterId = z.infer<typeof PrinterIdSchema>;

export const CanonicalPrinterRoleSchema = z.enum(['primary', 'backup']);
export type CanonicalPrinterRole = z.infer<typeof CanonicalPrinterRoleSchema>;

export const LegacyPrinterRoleSchema = z.enum(['active_bw', 'active_color', 'standby']);
export type LegacyPrinterRole = z.infer<typeof LegacyPrinterRoleSchema>;

export const PrinterRoleSchema = z.enum([
  'primary',
  'backup',
  'active_bw',
  'active_color',
  'standby',
]);
export type PrinterRole = z.infer<typeof PrinterRoleSchema>;

export const PrinterPrintModeSchema = z.enum(['bw_only', 'color_only', 'both']);
export type PrinterPrintMode = z.infer<typeof PrinterPrintModeSchema>;

export const PrinterStatusSchema = z.enum(['online', 'offline', 'busy', 'error']);
export type PrinterStatus = z.infer<typeof PrinterStatusSchema>;

export const PrinterConnectionTypeSchema = z.enum(['usb', 'network', 'virtual', 'unknown']);
export type PrinterConnectionType = z.infer<typeof PrinterConnectionTypeSchema>;
export const DuplexSupportSchema = z.enum(['supported', 'unsupported', 'unknown']);
export type DuplexSupport = z.infer<typeof DuplexSupportSchema>;
export const CapabilityProvenanceSchema = z.enum([
  'driver_query',
  'system_detected',
  'manual_verified',
  'unverified',
]);
export type CapabilityProvenance = z.infer<typeof CapabilityProvenanceSchema>;

export const HardwareAlertCodeSchema = z.enum([
  'none',
  'paper_jam',
  'paper_out',
  'door_open',
  'toner_low',
  'no_toner',
  'usb_unplugged',
  'network_unreachable',
  'spooler_stopped',
  'user_intervention',
]);
export type HardwareAlertCode = z.infer<typeof HardwareAlertCodeSchema>;

export const PrinterHardwareTelemetrySchema = z.object({
  hardwareAlert: HardwareAlertCodeSchema.default('none'),
  displayMessage: z.string().max(200).optional(),
  pendingQueueCount: z.number().int().nonnegative().default(0),
  isUsbConnected: z.boolean().optional(),
  activeJobProgress: z
    .object({
      jobId: z.string().min(3).max(64),
      totalPages: z.number().int().positive(),
      pagesPrinted: z.number().int().nonnegative(),
      percent: z.number().min(0).max(100),
    })
    .optional(),
});
export type PrinterHardwareTelemetry = z.infer<typeof PrinterHardwareTelemetrySchema>;

export const DiscoveredPrinterSchema = z.object({
  printerId: PrinterIdSchema,
  deviceId: z.string().trim().min(3).max(64).optional(),
  deviceHostname: z.string().trim().max(128).optional(),
  name: z.string().trim().min(1).max(120),
  driverName: z.string().trim().min(1).max(160),
  manufacturer: z.string().trim().max(120).optional(),
  model: z.string().trim().max(120).optional(),
  portName: z.string().trim().max(120).optional(),
  connectionType: PrinterConnectionTypeSchema.default('unknown'),
  isColorSupported: z.boolean().default(false),
  supportedPaperSizes: z.array(PaperSizeSchema).min(1).default(['A4']),
  duplexSupport: DuplexSupportSchema.default('unknown'),
  supportedDuplexSizes: z.array(PaperSizeSchema).default([]),
  capabilityProvenance: CapabilityProvenanceSchema.default('unverified'),
  status: PrinterStatusSchema.default('online'),
  isDefaultOsPrinter: z.boolean().default(false),
  isOsInstalled: z.boolean().default(true).optional(),
  isEnabled: z.boolean().default(true).optional(),
  printMode: PrinterPrintModeSchema.optional(),
  assignmentType: PrinterAssignmentTypeSchema.optional(),
  telemetry: PrinterHardwareTelemetrySchema.optional(),
  printableMarginsMm: PrintableMarginsMmSchema.optional(),
  printRates: StudioPrintRatesSchema.optional(),
  lastSeenAt: z.string().datetime(),
});
export type DiscoveredPrinter = z.infer<typeof DiscoveredPrinterSchema>;

export const AssignedStudioPrinterSchema = z.object({
  id: PrinterIdSchema,
  studioId: StudioIdSchema,
  deviceId: z.string().trim().min(3).max(64).optional(),
  deviceHostname: z.string().trim().max(128).optional(),
  boundUserId: z.string().trim().min(3).max(64).optional(),
  name: z.string().trim().min(1).max(120),
  driverName: z.string().trim().min(1).max(160),
  manufacturer: z.string().trim().max(120).optional(),
  model: z.string().trim().max(120).optional(),
  portName: z.string().trim().max(120).optional(),
  role: PrinterRoleSchema.default('backup'),
  printMode: PrinterPrintModeSchema.default('bw_only'),
  isEnabled: z.boolean().default(true),
  isColorSupported: z.boolean().default(false),
  supportedPaperSizes: z.array(PaperSizeSchema).min(1).default(['A4']),
  duplexSupport: DuplexSupportSchema.default('unknown'),
  supportedDuplexSizes: z.array(PaperSizeSchema).default([]),
  capabilityProvenance: CapabilityProvenanceSchema.default('unverified'),
  status: PrinterStatusSchema.default('online'),
  isDefaultOsPrinter: z.boolean().default(false),
  isOsInstalled: z.boolean().default(true).optional(),
  telemetry: PrinterHardwareTelemetrySchema.optional(),
  printableMarginsMm: PrintableMarginsMmSchema.optional(),
  printRates: StudioPrintRatesSchema.optional(),
  lastSeenAt: z.string().datetime(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type AssignedStudioPrinter = z.infer<typeof AssignedStudioPrinterSchema>;

export const ConfirmPrinterCapabilityRequestSchema = z.object({
  duplexSupport: z.enum(['supported', 'unsupported']),
  supportedDuplexSizes: z.array(PaperSizeSchema).optional(),
  isColorSupported: z.boolean().optional(),
});
export type ConfirmPrinterCapabilityRequest = z.infer<typeof ConfirmPrinterCapabilityRequestSchema>;

export const UnbindDeviceRequestSchema = z.object({
  reason: z.string().trim().max(200).optional(),
});
export type UnbindDeviceRequest = z.infer<typeof UnbindDeviceRequestSchema>;

export const UpdatePrinterConfigurationRequestSchema = z.object({
  supportedPaperSizes: z.array(PaperSizeSchema).min(1).optional(),
  supportedDuplexSizes: z.array(PaperSizeSchema).optional(),
  printRates: StudioPrintRatesSchema.optional(),
  clearFirstPrintPrices: z.array(FirstPrintClearTargetSchema).max(200).optional(),
  isEnabled: z.boolean().optional(),
  printMode: PrinterPrintModeSchema.optional(),
  isColorSupported: z.boolean().optional(),
  duplexSupport: DuplexSupportSchema.optional(),
  role: PrinterRoleSchema.optional(),
  name: z.string().trim().min(1).max(120).optional(),
});
export type UpdatePrinterConfigurationRequest = z.infer<
  typeof UpdatePrinterConfigurationRequestSchema
>;
