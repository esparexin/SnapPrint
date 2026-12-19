import { FastifyPluginAsync } from 'fastify';
import { Db } from 'mongodb';
import {
  ActivateStudioTrialResponseSchema,
  CreateSubscriptionOrderRequestSchema,
  CreateSubscriptionOrderResponseSchema,
  StudioSubscriptionResponseSchema,
  SubscriptionPlansResponseSchema,
  VerifySubscriptionPaymentRequestSchema,
  VerifySubscriptionPaymentResponseSchema,
} from '@snapprint/contracts';
import { AppConfig, loadConfig } from './config.js';
import { getDb } from './db.js';
import { createPaymentGatewayService, PaymentGatewayService } from './payment/gateway-service.js';
import { requireStudioPermission } from './plugins/authorization.js';
import { listActiveSubscriptionPlans } from './repositories/platform-plans.repository.js';
import { getStudioSubscription } from './repositories/subscription.repository.js';
import {
  activateStudioTrialFromCatalog,
  createCatalogSubscriptionOrder,
  verifyAndApplySubscriptionPayment,
} from './subscription-checkout.js';

export interface SubscriptionRouteOptions {
  db?: Db;
  config?: AppConfig;
  gateway?: PaymentGatewayService;
}

export const subscriptionRoutes: FastifyPluginAsync<SubscriptionRouteOptions> = async (
  app,
  opts
) => {
  const config = opts?.config ?? loadConfig();
  const getEffectiveDb = (): Db => opts?.db ?? getDb();
  const gateway = opts?.gateway ?? createPaymentGatewayService(config);

  app.get<{ Params: { studioId: string } }>(
    '/studios/:studioId/subscription',
    { preHandler: [requireStudioPermission('manage_studio', getEffectiveDb)] },
    async (request, reply) => {
      const sub = await getStudioSubscription(getEffectiveDb(), request.params.studioId);
      return reply.send(StudioSubscriptionResponseSchema.parse({ subscription: sub }));
    }
  );

  app.get<{ Params: { studioId: string } }>(
    '/studios/:studioId/subscription/plans',
    { preHandler: [requireStudioPermission('manage_studio', getEffectiveDb)] },
    async (_request, reply) => {
      const plans = await listActiveSubscriptionPlans(getEffectiveDb());
      return reply.send(SubscriptionPlansResponseSchema.parse({ plans }));
    }
  );

  app.post<{ Params: { studioId: string } }>(
    '/studios/:studioId/subscription/trial',
    { preHandler: [requireStudioPermission('manage_studio', getEffectiveDb)] },
    async (request, reply) => {
      const result = await activateStudioTrialFromCatalog(
        getEffectiveDb(),
        request.params.studioId
      );
      if (!result.ok) {
        return reply.status(result.status).send({
          statusCode: result.status,
          code: result.code,
          message: result.message,
        });
      }
      return reply.status(result.status).send(ActivateStudioTrialResponseSchema.parse(result.data));
    }
  );

  app.post<{ Params: { studioId: string } }>(
    '/studios/:studioId/subscription/order',
    { preHandler: [requireStudioPermission('manage_studio', getEffectiveDb)] },
    async (request, reply) => {
      const bodyResult = CreateSubscriptionOrderRequestSchema.safeParse(request.body);
      if (!bodyResult.success) {
        return reply.status(400).send({
          statusCode: 400,
          code: 'VALIDATION_ERROR',
          message: 'Invalid subscription order payload.',
        });
      }

      const result = await createCatalogSubscriptionOrder(
        getEffectiveDb(),
        gateway,
        request.params.studioId,
        bodyResult.data.plan
      );
      if (!result.ok) {
        return reply.status(result.status).send({
          statusCode: result.status,
          code: result.code,
          message: result.message,
        });
      }
      return reply
        .status(result.status)
        .send(CreateSubscriptionOrderResponseSchema.parse(result.data));
    }
  );

  app.post<{ Params: { studioId: string } }>(
    '/studios/:studioId/subscription/verify',
    { preHandler: [requireStudioPermission('manage_studio', getEffectiveDb)] },
    async (request, reply) => {
      const bodyResult = VerifySubscriptionPaymentRequestSchema.safeParse(request.body);
      if (!bodyResult.success) {
        return reply.status(400).send({
          statusCode: 400,
          code: 'VALIDATION_ERROR',
          message: 'Invalid payment verification payload.',
        });
      }

      const result = await verifyAndApplySubscriptionPayment(
        getEffectiveDb(),
        gateway,
        request.params.studioId,
        bodyResult.data
      );
      if (!result.ok) {
        return reply.status(result.status).send({
          statusCode: result.status,
          code: result.code,
          message: result.message,
        });
      }
      return reply
        .status(result.status)
        .send(VerifySubscriptionPaymentResponseSchema.parse(result.data));
    }
  );
};
