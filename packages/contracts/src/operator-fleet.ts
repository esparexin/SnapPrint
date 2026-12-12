import { z } from 'zod';
import { CustomPaperSizeSchema } from './document-print.js';
import { PaperSizeSchema, StandardPaperSizeDefinitionSchema } from './print-options.js';
import { StudioDeviceRecordSchema } from './printer-agent.js';
import {
  AssignedStudioPrinterSchema,
  CapabilityProvenanceSchema,
  DuplexSupportSchema,
  PrinterPrintModeSchema,
} from './printer-core.js';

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
