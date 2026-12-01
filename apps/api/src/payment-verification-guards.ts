import type { PaymentRecord } from '@snapprint/contracts';

interface VerificationError {
  status: number;
  code: string;
  message: string;
}

export function validatePaymentVerification(
  payment: PaymentRecord | null,
  orderId: string,
  sessionId: string,
  gatewayOrderId: string
): VerificationError | null {
  if (!payment || payment.orderId !== orderId || payment.sessionId !== sessionId) {
    return { status: 404, code: 'PAYMENT_NOT_FOUND', message: 'Payment not found.' };
  }
  if (!payment.gatewayOrderId || payment.gatewayOrderId !== gatewayOrderId) {
    return {
      status: 400,
      code: 'GATEWAY_ORDER_MISMATCH',
      message: 'Payment does not match gateway order.',
    };
  }
  if (!['CREATED', 'PENDING', 'FAILED', 'SUCCEEDED'].includes(payment.status)) {
    return {
      status: 409,
      code: 'PAYMENT_STATE_CONFLICT',
      message: 'Payment cannot be verified in its current state.',
    };
  }
  return null;
}
