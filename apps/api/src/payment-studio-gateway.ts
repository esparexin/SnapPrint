import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Db } from 'mongodb';
import { resolveStudioPaymentFlags } from '@snapprint/domain';
import type { AppConfig } from './config.js';
import type { PaymentGatewayService } from './payment/gateway-service.js';
import { resolveEffectiveGateway } from './payment/gateway-service.js';
import { extractCustomerSessionId } from './payment-verification-guards.js';
import { findStudioDocumentBySlug } from './repositories/studio.repository.js';

export async function getPaymentStudioAndGateway(
  db: Db,
  slug: string,
  gateway: PaymentGatewayService,
  config: AppConfig,
  override?: PaymentGatewayService
) {
  const doc = await findStudioDocumentBySlug(db, slug);
  if (!doc) return null;
  const studio = {
    id: doc.id,
    slug: doc.slug,
    name: doc.name,
    status: doc.status,
    settings: doc.settings,
  };
  const gw = resolveEffectiveGateway(
    override ?? gateway,
    doc.payment?.razorpayKeyId,
    doc.razorpayKeySecret,
    config.razorpayWebhookSecret
  );
  return { doc, studio, gw };
}

export async function resolvePaymentCustomerContext(
  db: Db,
  request: FastifyRequest<{ Params: { slug: string } }>,
  reply: FastifyReply,
  gateway: PaymentGatewayService,
  config: AppConfig,
  override?: PaymentGatewayService
) {
  const ctx = await getPaymentStudioAndGateway(db, request.params.slug, gateway, config, override);
  if (!ctx) {
    reply
      .status(404)
      .send({ statusCode: 404, code: 'STUDIO_NOT_FOUND', message: 'Studio not found.' });
    return null;
  }
  const sessionId = extractCustomerSessionId(request.headers, config.sessionSecret, ctx.studio.id);
  if (!sessionId) {
    reply.status(401).send({
      statusCode: 401,
      code: 'INVALID_SESSION_TOKEN',
      message: 'Valid customer session required.',
    });
    return null;
  }
  return { ...ctx, sessionId };
}

export function ensureOnlinePaymentEnabled(
  doc: NonNullable<Awaited<ReturnType<typeof findStudioDocumentBySlug>>>,
  reply: FastifyReply
): boolean {
  const paymentFlags = resolveStudioPaymentFlags({ payment: doc.payment, settings: doc.settings });
  if (!paymentFlags.enableOnlinePayment) {
    reply.status(403).send({
      statusCode: 403,
      code: 'ONLINE_PAYMENT_DISABLED',
      message: 'Online payment is not enabled for this shop.',
    });
    return false;
  }
  return true;
}
