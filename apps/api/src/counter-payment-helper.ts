import crypto from 'node:crypto';
import { Db } from 'mongodb';
import { CounterPaymentRequest, OrderRecord, PaymentRecord } from '@snapprint/contracts';
import { validatePaymentAttempt } from '@snapprint/domain';
import type { PaymentGatewayService } from './payment/gateway-service.js';
import {
  cancelUncapturedOnlinePaymentsForOrder,
  reconcileOrderPaymentAndDispatch,
  reconcilePendingOnlineBeforeCounterPayment,
} from './payment-sync.js';
import {
  acquireCounterPaymentLease,
  releaseCounterPaymentLease,
} from './repositories/order-payment-lease.repository.js';
import { findOrderById } from './repositories/order.repository.js';
import { createPaymentRecord } from './repositories/payment.repository.js';

export type CounterPaymentOutcome =
  | { ok: true; payment: PaymentRecord; order: OrderRecord | null }
  | { ok: false; statusCode: number; code: string; message: string };

export async function executeOperatorCounterPayment(
  db: Db,
  params: {
    studioId: string;
    orderId: string;
    operatorUserId?: string;
    payload: CounterPaymentRequest;
    gateway: PaymentGatewayService;
  }
): Promise<CounterPaymentOutcome> {
  const { studioId, orderId, operatorUserId, payload, gateway } = params;
  const leaseClaimed = await acquireCounterPaymentLease(db, studioId, orderId);
  if (!leaseClaimed) {
    const existing = await findOrderById(db, studioId, orderId);
    if (!existing) {
      return {
        ok: false,
        statusCode: 404,
        code: 'ORDER_NOT_FOUND',
        message: 'Order was not found.',
      };
    }
    return {
      ok: false,
      statusCode: 409,
      code: 'PAYMENT_IN_PROGRESS',
      message: 'Another payment update is already in progress for this order.',
    };
  }

  try {
    const order = await findOrderById(db, studioId, orderId);
    if (!order) {
      return {
        ok: false,
        statusCode: 404,
        code: 'ORDER_NOT_FOUND',
        message: 'Order was not found.',
      };
    }

    const precheck = await reconcilePendingOnlineBeforeCounterPayment(db, studioId, order, gateway);
    if (precheck.alreadyPaid) {
      return {
        ok: false,
        statusCode: 409,
        code: 'ORDER_ALREADY_PAID',
        message: 'Online payment was already captured for this order.',
      };
    }

    const effectiveOrder = precheck.order;
    const validation = validatePaymentAttempt(
      {
        totalAmountMinor: effectiveOrder.totalAmountMinor,
        paidAmountMinor: effectiveOrder.paidAmountMinor ?? 0,
        paymentStatus: effectiveOrder.paymentStatus ?? 'UNPAID',
        status: effectiveOrder.status,
      },
      payload.amountMinor
    );
    if (!validation.valid) {
      return {
        ok: false,
        statusCode: 400,
        code: validation.error ?? 'VALIDATION_ERROR',
        message: `Payment attempt invalid: ${validation.error}`,
      };
    }

    const now = new Date().toISOString();
    const paymentRecord: PaymentRecord = {
      paymentId: `pay_cnt_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`,
      orderId: effectiveOrder.orderId,
      studioId,
      sessionId: effectiveOrder.sessionId,
      method: payload.method,
      amountMinor: payload.amountMinor,
      currency: 'INR',
      status: 'SUCCEEDED',
      recordedByUserId: operatorUserId,
      notes: payload.notes,
      gatewayCapturedAt: now,
      createdAt: now,
      updatedAt: now,
    };

    const createdPayment = await createPaymentRecord(db, paymentRecord);
    const reconciled = await reconcileOrderPaymentAndDispatch(
      db,
      studioId,
      effectiveOrder.orderId,
      effectiveOrder.totalAmountMinor,
      { dispatchIfPaid: true }
    );
    if (reconciled.paymentStatus === 'PAID') {
      await cancelUncapturedOnlinePaymentsForOrder(db, studioId, effectiveOrder.orderId);
    }

    return { ok: true, payment: createdPayment, order: reconciled.order };
  } finally {
    await releaseCounterPaymentLease(db, studioId, orderId).catch(() => {});
  }
}
