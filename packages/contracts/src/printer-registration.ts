import { z } from 'zod';
import { DiscoveredPrinterSchema } from './printer.js';

export const AgentRegisterPrintersRequestSchema = z.object({
  printers: z.array(DiscoveredPrinterSchema).min(1),
});
export type AgentRegisterPrintersRequest = z.infer<typeof AgentRegisterPrintersRequestSchema>;
