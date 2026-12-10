import type { DocumentDeletionStatus, OrderPaymentStatus } from '@snapprint/contracts';
import { isDocumentExpired } from './document-retention.js';

export interface PrintAuthorizationContext {
  orderPaymentStatus: OrderPaymentStatus;
}

export interface PrintAuthorizationResult {
  allowed: boolean;
  reason?: 'PAYMENT_REQUIRED_BEFORE_PRINT';
}

export function isOrderStartPrintAllowed(
  orderPaymentStatus: OrderPaymentStatus | undefined
): boolean {
  return canAuthorizePrint({
    orderPaymentStatus: orderPaymentStatus ?? 'UNPAID',
  }).allowed;
}

export function canAuthorizePrint(context: PrintAuthorizationContext): PrintAuthorizationResult {
  if (context.orderPaymentStatus === 'PAID') {
    return { allowed: true };
  }

  return {
    allowed: false,
    reason: 'PAYMENT_REQUIRED_BEFORE_PRINT',
  };
}

export function isOrderPaymentDispatchable(paymentStatus: OrderPaymentStatus | undefined): boolean {
  return paymentStatus === 'PAID';
}

export interface OrderDocumentAccessResult {
  allowed: boolean;
  reason?: 'DOCUMENT_DELETED' | 'DOCUMENT_EXPIRED';
}

/**
 * Authorizes operator document preview independently of payment status.
 * Enforces both confirmed deletion and authoritative 24-hour document expiration.
 */
export function canAccessOrderDocumentPreview(
  context: {
    isDeleted?: boolean;
    deletionStatus?: DocumentDeletionStatus;
    expiresAt?: Date | string;
    uploadedAt?: Date | string;
    createdAt?: Date | string;
  },
  now: Date = new Date()
): OrderDocumentAccessResult {
  if (context.isDeleted || context.deletionStatus === 'deleted') {
    return { allowed: false, reason: 'DOCUMENT_DELETED' };
  }
  if (context.deletionStatus === 'deletion_pending' || isDocumentExpired(context, now)) {
    return { allowed: false, reason: 'DOCUMENT_EXPIRED' };
  }
  return { allowed: true };
}
