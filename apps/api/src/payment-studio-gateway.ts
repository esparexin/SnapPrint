import type { Db } from 'mongodb';
import type { AppConfig } from './config.js';
import type { PaymentGatewayService } from './payment/gateway-service.js';
import { resolveEffectiveGateway } from './payment/gateway-service.js';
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
