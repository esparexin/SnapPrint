import crypto from 'node:crypto';
import { Db } from 'mongodb';
import { StudioSubscriptionRecord } from '@snapprint/contracts';
import { PaymentGatewayService } from './payment/gateway-service.js';
import { findSubscriptionPlanById } from './repositories/platform-plans.repository.js';
import {
  applySubscriptionRenewal,
  createSubscriptionOrder,
  findSubscriptionOrderByGatewayOrderId,
  getStudioSubscription,
  updateSubscriptionOrderStatus,
} from './repositories/subscription.repository.js';

export type CheckoutHelperResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; code: string; message: string };

export async function activateStudioTrialFromCatalog(
  db: Db,
  studioId: string
): Promise<CheckoutHelperResult<{ subscription: StudioSubscriptionRecord }>> {
  const existing = await getStudioSubscription(db, studioId);
  if (existing) {
    return {
      ok: false,
      status: 400,
      code: 'TRIAL_ALREADY_USED',
      message: 'Studio has already activated a trial or subscription.',
    };
  }

  const freePlan = await findSubscriptionPlanById(db, 'free');
  if (!freePlan || !freePlan.isActive || freePlan.category !== 'free') {
    return {
      ok: false,
      status: 400,
      code: 'PLAN_UNAVAILABLE',
      message: 'Free trial plan is currently unavailable.',
    };
  }

  const activated = await applySubscriptionRenewal(
    db,
    studioId,
    freePlan.id,
    new Date(),
    freePlan.durationDays
  );
  return { ok: true, status: 201, data: { subscription: activated } };
}

export async function createCatalogSubscriptionOrder(
  db: Db,
  gateway: PaymentGatewayService,
  studioId: string,
  plan: string
): Promise<
  CheckoutHelperResult<{
    subscriptionOrderId: string;
    gatewayOrderId: string;
    amountMinor: number;
    currency: 'INR';
    keyId: string;
    plan: string;
    durationDays: number;
  }>
> {
  const catalogPlan = await findSubscriptionPlanById(db, plan);
  if (catalogPlan?.category === 'free') {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_PLAN',
      message: 'Free plan trial cannot be purchased via order.',
    };
  }
  if (!catalogPlan || !catalogPlan.isActive) {
    return {
      ok: false,
      status: 400,
      code: 'PLAN_UNAVAILABLE',
      message: 'Selected subscription plan is unavailable or retired.',
    };
  }

  const amountMinor = Math.round(catalogPlan.priceRupees * 100);
  const durationDays = catalogPlan.durationDays;
  if (amountMinor <= 0) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_PLAN',
      message: 'Paid subscription plan must have a positive price.',
    };
  }

  const subscriptionOrderId = `subord_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
  const gatewayOrder = await gateway.createGatewayOrder({
    orderId: subscriptionOrderId,
    amountMinor,
    currency: 'INR',
    notes: { studioId, plan: catalogPlan.id, subscriptionOrderId },
  });

  await createSubscriptionOrder(db, {
    subscriptionOrderId,
    studioId,
    plan: catalogPlan.id,
    planName: catalogPlan.name,
    durationDays,
    amountMinor,
    currency: 'INR',
    gatewayOrderId: gatewayOrder.gatewayOrderId,
    status: 'CREATED',
  });

  return {
    ok: true,
    status: 201,
    data: {
      subscriptionOrderId,
      gatewayOrderId: gatewayOrder.gatewayOrderId,
      amountMinor,
      currency: 'INR',
      keyId: gateway.getKeyId(),
      plan: catalogPlan.id,
      durationDays,
    },
  };
}

export async function verifyAndApplySubscriptionPayment(
  db: Db,
  gateway: PaymentGatewayService,
  studioId: string,
  payload: { gatewayOrderId: string; gatewayPaymentId: string; gatewaySignature: string }
): Promise<
  CheckoutHelperResult<{
    success: true;
    status: 'PAID';
    subscription: StudioSubscriptionRecord | null;
  }>
> {
  const { gatewayOrderId, gatewayPaymentId, gatewaySignature } = payload;
  if (!gateway.verifyPaymentSignature(gatewayOrderId, gatewayPaymentId, gatewaySignature)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_PAYMENT_SIGNATURE',
      message: 'Razorpay payment signature verification failed.',
    };
  }

  const subOrder = await findSubscriptionOrderByGatewayOrderId(db, gatewayOrderId);
  if (!subOrder || subOrder.studioId !== studioId) {
    return {
      ok: false,
      status: 404,
      code: 'SUBSCRIPTION_ORDER_NOT_FOUND',
      message: 'Subscription order not found for this studio.',
    };
  }

  let updatedSub = await getStudioSubscription(db, studioId);
  if (subOrder.status !== 'PAID') {
    const capturedAt = new Date().toISOString();
    const paidOrder = await updateSubscriptionOrderStatus(db, gatewayOrderId, 'PAID', {
      gatewayPaymentId,
      capturedAt,
    });
    if (paidOrder) {
      updatedSub = await applySubscriptionRenewal(
        db,
        studioId,
        paidOrder.plan,
        capturedAt,
        paidOrder.durationDays
      );
    } else {
      updatedSub = await getStudioSubscription(db, studioId);
    }
  }

  return {
    ok: true,
    status: 200,
    data: { success: true, status: 'PAID', subscription: updatedSub },
  };
}
