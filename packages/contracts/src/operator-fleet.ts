import { z } from 'zod';
import { CustomPaperSizeSchema } from './document-print.js';
import { PaperSizeSchema, StandardPaperSizeDefinitionSchema } from './print-options.js';
import { StudioDeviceRecordSchema } from './printer-agent.js';
import {
  AssignedStudioPrinterSchema,
  CapabilityProvenanceSchema,
  DuplexSupportSchema,
  PrinterPrintModeSchema,
  PrinterRoleSchema,
} from './printer-core.js';
import { PrintJobStatusSchema } from './printer-agent.js';

export const StudioFleetAllowanceSchema = z.object({
  registeredCount: z.number().int().nonnegative(),
  activeCount: z.number().int().nonnegative(),
  /** @deprecated Legacy quota field, retained for wire compatibility. */
  maxActivePrinters: z.number().int().optional(),
  /** @deprecated Legacy remaining-capacity field, retained for wire compatibility. */
  remainingActiveCapacity: z.number().int().optional(),
  activeBwPrinterId: z.string().optional(),
  activeColorPrinterId: z.string().optional(),
  isLimitReached: z.boolean(),
});
export type StudioFleetAllowance = z.infer<typeof StudioFleetAllowanceSchema>;

export const StudioPrinterSchema = AssignedStudioPrinterSchema.omit({
  boundUserId: true,
  printableMarginsMm: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  printMode: PrinterPrintModeSchema.optional(),
  isEnabled: z.boolean().optional(),
  supportedPaperSizes: z.array(PaperSizeSchema),
  duplexSupport: DuplexSupportSchema.optional(),
  supportedDuplexSizes: z.array(PaperSizeSchema).optional(),
  capabilityProvenance: CapabilityProvenanceSchema.optional(),
  isDefaultOsPrinter: z.boolean().optional(),
  isOsInstalled: z.boolean().optional(),
  assignmentType: z.string().optional(),
});
export type StudioPrinter = z.infer<typeof StudioPrinterSchema>;

export const StudioPrintersResponseSchema = z.object({
  printers: z.array(StudioPrinterSchema),
  allowance: StudioFleetAllowanceSchema.optional(),
});
export type StudioPrintersResponse = z.infer<typeof StudioPrintersResponseSchema>;

export const StudioDevicesResponseSchema = z.object({
  devices: z.array(StudioDeviceRecordSchema),
});
export type StudioDevicesResponse = z.infer<typeof StudioDevicesResponseSchema>;

export const StudioPaperSizesResponseSchema = z.object({
  standard: z.array(StandardPaperSizeDefinitionSchema),
  custom: z.array(CustomPaperSizeSchema),
  enabledSizes: z.array(PaperSizeSchema).optional(),
});
export type StudioPaperSizesResponse = z.infer<typeof StudioPaperSizesResponseSchema>;

export const RevokeDeviceResponseSchema = z.object({
  success: z.boolean(),
  deviceId: z.string(),
  status: z.literal('revoked'),
});
export type RevokeDeviceResponse = z.infer<typeof RevokeDeviceResponseSchema>;

export const DeleteDeviceResponseSchema = z.object({
  success: z.boolean(),
  deviceId: z.string(),
});
export type DeleteDeviceResponse = z.infer<typeof DeleteDeviceResponseSchema>;

export const UpdatePrinterRoleResponseSchema = z.object({
  success: z.boolean(),
  printerId: z.string(),
  role: PrinterRoleSchema,
});
export type UpdatePrinterRoleResponse = z.infer<typeof UpdatePrinterRoleResponseSchema>;

export const DeletePrinterResponseSchema = z.object({
  success: z.boolean(),
  printerId: z.string(),
});
export type DeletePrinterResponse = z.infer<typeof DeletePrinterResponseSchema>;

export const ConfirmPrinterCapabilityResponseSchema = z.object({
  success: z.boolean(),
  printerId: z.string(),
  duplexSupport: z.enum(['supported', 'unsupported']),
  capabilityProvenance: CapabilityProvenanceSchema,
});
export type ConfirmPrinterCapabilityResponse = z.infer<
  typeof ConfirmPrinterCapabilityResponseSchema
>;

export const UnbindDeviceResponseSchema = z.object({
  success: z.boolean(),
  deviceId: z.string(),
  status: z.literal('unbound'),
});
export type UnbindDeviceResponse = z.infer<typeof UnbindDeviceResponseSchema>;

export const ToggleCustomPaperSizeResponseSchema = z.object({
  success: z.boolean(),
  id: z.string(),
  isEnabled: z.boolean(),
});
export type ToggleCustomPaperSizeResponse = z.infer<typeof ToggleCustomPaperSizeResponseSchema>;

export const RequeuePrintJobResponseSchema = z.object({
  success: z.boolean(),
  jobId: z.string(),
  status: PrintJobStatusSchema,
});
export type RequeuePrintJobResponse = z.infer<typeof RequeuePrintJobResponseSchema>;

export const PrinterConfigurationUpdateResponseSchema = z.object({
  success: z.boolean(),
  printer: StudioPrinterSchema,
});
export type PrinterConfigurationUpdateResponse = z.infer<
  typeof PrinterConfigurationUpdateResponseSchema
>;
