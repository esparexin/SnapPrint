import { describe, expect, it } from 'vitest';
import type { OrderPaymentStatus } from '@snapprint/contracts';
import {
  canAccessOrderDocumentPreview,
  canAuthorizePrint,
  isOrderPaymentDispatchable,
  isOrderStartPrintAllowed,
} from './print-authorization.js';

describe('Print Authorization Policy (Strict Payment-Before-Print)', () => {
  it('allows printing and dispatch only when orderPaymentStatus is PAID', () => {
    expect(canAuthorizePrint({ orderPaymentStatus: 'PAID' })).toEqual({ allowed: true });
    expect(isOrderPaymentDispatchable('PAID')).toBe(true);
    expect(isOrderStartPrintAllowed('PAID')).toBe(true);
  });

  it('rejects printing and dispatch for all non-PAID statuses', () => {
    const blockedStatuses: OrderPaymentStatus[] = [
      'UNPAID',
      'PARTIALLY_PAID',
      'PAYMENT_FAILED',
      'REFUNDED',
    ];

    for (const status of blockedStatuses) {
      expect(canAuthorizePrint({ orderPaymentStatus: status })).toEqual({
        allowed: false,
        reason: 'PAYMENT_REQUIRED_BEFORE_PRINT',
      });
      expect(isOrderPaymentDispatchable(status)).toBe(false);
      expect(isOrderStartPrintAllowed(status)).toBe(false);
    }

    expect(isOrderPaymentDispatchable(undefined)).toBe(false);
    expect(isOrderStartPrintAllowed(undefined)).toBe(false);
  });

  it('separates document preview access from payment status', () => {
    expect(canAccessOrderDocumentPreview({ isDeleted: false })).toEqual({ allowed: true });
    expect(canAccessOrderDocumentPreview({})).toEqual({ allowed: true });
    expect(canAccessOrderDocumentPreview({ isDeleted: true })).toEqual({
      allowed: false,
      reason: 'DOCUMENT_DELETED',
    });
  });
});
