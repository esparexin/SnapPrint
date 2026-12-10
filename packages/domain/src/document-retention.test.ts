import { describe, expect, it } from 'vitest';
import {
  calculateDocumentExpiry,
  DOCUMENT_EXPIRED_PRINT_MESSAGE,
  DOCUMENT_RETENTION_HOURS,
  DOCUMENT_RETENTION_MS,
  formatDocumentRetentionRemaining,
  isDocumentAccessible,
  isDocumentExpired,
  resolveDocumentDeletionState,
  resolveDocumentRetentionDisplay,
} from './document-retention.js';
import { canAccessOrderDocumentPreview } from './print-authorization.js';

describe('document-retention domain rules', () => {
  it('defines a 24-hour retention period from original upload timestamp', () => {
    expect(DOCUMENT_RETENTION_HOURS).toBe(24);
    expect(DOCUMENT_RETENTION_MS).toBe(86_400_000);

    const uploadedAt = new Date('2026-12-10T00:00:00.000Z');
    const expiresAt = calculateDocumentExpiry(uploadedAt);
    expect(expiresAt.toISOString()).toBe('2026-12-11T00:00:00.000Z');
  });

  it('enforces exact 24-hour boundary without extension', () => {
    const uploadedAt = '2026-12-10T00:00:00.000Z';
    const expiresAt = '2026-12-11T00:00:00.000Z';

    expect(
      isDocumentExpired({ uploadedAt, expiresAt }, Date.parse('2026-12-10T23:59:59.999Z'))
    ).toBe(false);
    expect(
      isDocumentExpired({ uploadedAt, expiresAt }, Date.parse('2026-12-11T00:00:00.000Z'))
    ).toBe(true);
    expect(
      isDocumentAccessible(
        { uploadedAt, expiresAt, deletionStatus: 'active' },
        Date.parse(expiresAt)
      )
    ).toBe(false);
  });

  it('formats remaining retention time and display states accurately', () => {
    expect(formatDocumentRetentionRemaining((23 * 60 + 45) * 60_000)).toBe('23h 45m');
    expect(formatDocumentRetentionRemaining((12 * 60 + 30) * 60_000)).toBe('12h 30m');
    expect(formatDocumentRetentionRemaining(45 * 60_000)).toBe('45m');
    expect(formatDocumentRetentionRemaining(59_000)).toBe('<1m');
    expect(formatDocumentRetentionRemaining(0)).toBe('Deletion pending');

    const expiresAt = '2026-12-11T00:00:00.000Z';
    expect(
      resolveDocumentRetentionDisplay(
        { expiresAt, deletionStatus: 'active' },
        Date.parse('2026-12-10T23:15:00.000Z')
      )
    ).toEqual({ kind: 'warning', label: '45m', remainingMs: 45 * 60_000 });

    expect(
      resolveDocumentRetentionDisplay(
        { expiresAt, deletionStatus: 'active' },
        Date.parse('2026-12-11T00:00:00.000Z')
      )
    ).toEqual({ kind: 'deletion_pending', label: 'Deletion pending', remainingMs: 0 });

    expect(
      resolveDocumentRetentionDisplay(
        { expiresAt, isDeleted: true, deletionStatus: 'deleted' },
        Date.parse('2026-12-10T10:00:00.000Z')
      )
    ).toEqual({ kind: 'deleted', label: 'Deleted' });
  });

  it('blocks preview access once expired or deletion_pending', () => {
    const expiresAt = '2026-12-11T00:00:00.000Z';
    expect(
      canAccessOrderDocumentPreview({ expiresAt }, new Date('2026-12-10T23:59:00.000Z'))
    ).toEqual({ allowed: true });
    expect(
      canAccessOrderDocumentPreview({ expiresAt }, new Date('2026-12-11T00:00:00.000Z'))
    ).toEqual({ allowed: false, reason: 'DOCUMENT_EXPIRED' });
    expect(resolveDocumentDeletionState({ deletionStatus: 'deletion_pending' })).toBe(
      'deletion_pending'
    );
    expect(DOCUMENT_EXPIRED_PRINT_MESSAGE).toBe(
      'Document expired. Please upload the document again to place a new print order.'
    );
  });
});
