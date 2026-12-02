import { z } from 'zod';

export * from './printer-core.js';
export * from './printer-agent.js';

export const ToggleCustomPaperSizeRequestSchema = z.object({
  isEnabled: z.boolean(),
});
export type ToggleCustomPaperSizeRequest = z.infer<typeof ToggleCustomPaperSizeRequestSchema>;
