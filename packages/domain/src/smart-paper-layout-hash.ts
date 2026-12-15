import { createHash } from 'node:crypto';
import { SmartPaperLayout, SmartPaperLayoutSchema } from '@snapprint/contracts';

/**
 * Computes a deterministic SHA-256 hash of a validated Smart Paper layout snapshot.
 * Server-only: uses Node.js crypto.
 */
export function hashSmartPaperLayout(layout: SmartPaperLayout): string {
  const parsed = SmartPaperLayoutSchema.parse(layout);
  return createHash('sha256').update(JSON.stringify(parsed)).digest('hex');
}
