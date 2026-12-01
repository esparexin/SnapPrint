import type { Db } from 'mongodb';
import type { PaymentRecord, PaymentVerifyRequest } from '@snapprint/contracts';
import type { PaymentGatewayService } from './payment/gateway-service.js';
import { syncPayment } from './payment-sync.js';
import { findOrderById } from './repositories/order.repository.js';
import { findPaymentById, updatePaymentStatus } from './repositories/payment.repository.js';
import { autoDispatchOrderPrintJobs } from './repositories/printer.repository.js';
import { resolveSessionIdFromHeader } from './session-token.js';

interface VerificationError {
  status: number;
  code: string;
  message: string;
}

export function extractCustomerSessionId(
  headers: { authorization?: string; 'x-session-token'?: string | string[] },
  secret: string,
  studioId: string
): string | null {
  const tokenHeader =
    (typeof headers['x-session-token'] === 'string' ? headers['x-session-token'] : undefined) ??
    headers.authorization;
  return resolveSessionIdFromHeader(tokenHeader, secret, studioId);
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

export async function verifyAndReconcilePayment(
  db: Db,
  studioId: string,
  orderId: string,
  sessionId: string,
  body: PaymentVerifyRequest,
  gw: PaymentGatewayService
): Promise<{ ok: true; payment: PaymentRecord } | { ok: false; error: VerificationError }> {
  const { paymentId, gatewayOrderId, gatewayPaymentId, gatewaySignature } = body;
  const payment = await findPaymentById(db, studioId, paymentId);
  const guard = validatePaymentVerification(payment, orderId, sessionId, gatewayOrderId);
  if (guard) return { ok: false, error: guard };
  if (!payment) {
    return {
      ok: false,
      error: { status: 404, code: 'PAYMENT_NOT_FOUND', message: 'Payment not found.' },
    };
  }

  const order = await findOrderById(db, studioId, payment.orderId);
  if (!order || order.sessionId !== sessionId) {
    return {
      ok: false,
      error: { status: 404, code: 'ORDER_NOT_FOUND', message: 'Order not found.' },
    };
  }
  if (payment.status === 'SUCCEEDED') return { ok: true, payment };

  const isValid = gw.verifyPaymentSignature(
    payment.gatewayOrderId!,
    gatewayPaymentId,
    gatewaySignature
  );
  if (!isValid) {
    const failedUpdate = await updatePaymentStatus(db, studioId, paymentId, 'FAILED', {
      gatewayPaymentId,
      gatewaySignature,
    });
    if (failedUpdate) await syncPayment(db, studioId, payment.orderId, order.totalAmountMinor);
    return {
      ok: false,
      error: { status: 400, code: 'INVALID_PAYMENT_SIGNATURE', message: 'Signature failed.' },
    };
  }

  const updatedPayment = await updatePaymentStatus(db, studioId, paymentId, 'SUCCEEDED', {
    gatewayPaymentId,
    gatewaySignature,
    gatewayCapturedAt: new Date().toISOString(),
  });
  if (!updatedPayment) {
    const latest = await findPaymentById(db, studioId, paymentId);
    if (latest?.status === 'SUCCEEDED') return { ok: true, payment: latest };
    return {
      ok: false,
      error: { status: 409, code: 'PAYMENT_STATE_CONFLICT', message: 'Payment state conflict.' },
    };
  }

  const summary = await syncPayment(db, studioId, payment.orderId, order.totalAmountMinor);
  if (summary.paymentStatus === 'PAID')
    await autoDispatchOrderPrintJobs(db, studioId, payment.orderId);
  return { ok: true, payment: updatedPayment };
}
