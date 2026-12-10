import {
  DOCUMENT_RETENTION_HOURS,
  DOCUMENT_RETENTION_MS,
  type DocumentDeletionStatus,
} from '@snapprint/contracts';

export { DOCUMENT_RETENTION_HOURS, DOCUMENT_RETENTION_MS };

export const DOCUMENT_WARNING_THRESHOLD_MS = 60 * 60 * 1000;

export const DOCUMENT_EXPIRED_PRINT_MESSAGE =
  'Document expired. Please upload the document again to place a new print order.';

export interface DocumentRetentionContext {
  isDeleted?: boolean;
  deletionStatus?: DocumentDeletionStatus;
  expiresAt?: Date | string;
  uploadedAt?: Date | string;
  createdAt?: Date | string;
}

export type DocumentRetentionDisplayKind =
  | 'countdown'
  | 'warning'
  | 'deletion_pending'
  | 'deleted'
  | 'none';

export interface DocumentRetentionDisplay {
  kind: DocumentRetentionDisplayKind;
  label: string;
  remainingMs?: number;
}

function toTimestampMs(val?: Date | string): number | null {
  if (val instanceof Date) {
    const t = val.getTime();
    return Number.isNaN(t) ? null : t;
  }
  if (typeof val === 'string' && val.trim()) {
    const t = Date.parse(val);
    return Number.isNaN(t) ? null : t;
  }
  return null;
}

/**
 * Authoritative 24-hour document retention deadline from original upload timestamp.
 * Never extended or restarted by order, payment, dispatch, retry, or session events.
 */
export function calculateDocumentExpiry(uploadedAt: Date | string): Date {
  const ms = toTimestampMs(uploadedAt);
  if (ms === null) {
    throw new Error('Valid upload timestamp is required to calculate document expiry.');
  }
  return new Date(ms + DOCUMENT_RETENTION_MS);
}

export function resolveDocumentExpiryIso(ctx: DocumentRetentionContext): string | undefined {
  const explicitMs = toTimestampMs(ctx.expiresAt);
  if (explicitMs !== null) return new Date(explicitMs).toISOString();
  const uploadMs = toTimestampMs(ctx.uploadedAt ?? ctx.createdAt);
  if (uploadMs !== null) return new Date(uploadMs + DOCUMENT_RETENTION_MS).toISOString();
  return undefined;
}

export function isDocumentExpired(
  ctx: DocumentRetentionContext,
  now: Date | number = Date.now()
): boolean {
  const nowMs = typeof now === 'number' ? now : now.getTime();
  const expiresIso = resolveDocumentExpiryIso(ctx);
  if (!expiresIso) return false;
  return nowMs >= Date.parse(expiresIso);
}

export function resolveDocumentDeletionState(
  ctx: DocumentRetentionContext,
  now: Date | number = Date.now()
): DocumentDeletionStatus {
  if (ctx.isDeleted || ctx.deletionStatus === 'deleted') {
    return 'deleted';
  }
  if (ctx.deletionStatus === 'deletion_pending' || isDocumentExpired(ctx, now)) {
    return 'deletion_pending';
  }
  return 'active';
}

export function isDocumentAccessible(
  ctx: DocumentRetentionContext,
  now: Date | number = Date.now()
): boolean {
  return resolveDocumentDeletionState(ctx, now) === 'active';
}

export function formatDocumentRetentionRemaining(remainingMs: number): string {
  if (remainingMs <= 0) return 'Deletion pending';
  if (remainingMs < 60_000) return '<1m';
  const totalMinutes = Math.floor(remainingMs / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

export function resolveDocumentRetentionDisplay(
  ctx: DocumentRetentionContext,
  now: Date | number = Date.now()
): DocumentRetentionDisplay {
  const state = resolveDocumentDeletionState(ctx, now);
  if (state === 'deleted') {
    return { kind: 'deleted', label: 'Deleted' };
  }
  const expiresIso = resolveDocumentExpiryIso(ctx);
  if (!expiresIso) {
    return { kind: 'none', label: '' };
  }
  const nowMs = typeof now === 'number' ? now : now.getTime();
  const remainingMs = Date.parse(expiresIso) - nowMs;
  if (state === 'deletion_pending' || remainingMs <= 0) {
    return { kind: 'deletion_pending', label: 'Deletion pending', remainingMs: 0 };
  }
  return {
    kind: remainingMs < DOCUMENT_WARNING_THRESHOLD_MS ? 'warning' : 'countdown',
    label: formatDocumentRetentionRemaining(remainingMs),
    remainingMs,
  };
}
