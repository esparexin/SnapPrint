import type { OrderPaymentStatus } from '@snapprint/contracts';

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
  reason?: 'DOCUMENT_DELETED';
}

/**
 * Authorizes operator document preview independently of payment status.
 * Payment enforcement applies strictly to physical print authorization, not preview.
 */
export function canAccessOrderDocumentPreview(context: {
  isDeleted?: boolean;
}): OrderDocumentAccessResult {
  if (context.isDeleted) {
    return { allowed: false, reason: 'DOCUMENT_DELETED' };
  }
  return { allowed: true };
}
