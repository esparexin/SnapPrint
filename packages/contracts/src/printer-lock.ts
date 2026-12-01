import { z } from 'zod';

export const PrinterAssignmentTypeSchema = z.enum(['agent_discovered', 'admin_assigned']);
export type PrinterAssignmentType = z.infer<typeof PrinterAssignmentTypeSchema>;

export const PrinterConfigLockSchema = z.object({
  managedByAdmin: z.boolean().default(true),
  paperSizesLocked: z.boolean().default(false),
  capabilitiesLocked: z.boolean().default(false),
  updatedBy: z.string().optional(),
  updatedAt: z.string().datetime().optional(),
});
export type PrinterConfigLock = z.infer<typeof PrinterConfigLockSchema>;
