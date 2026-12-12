import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Db } from 'mongodb';
import { QuoteRequestSchema, QuoteResponseSchema } from '@snapprint/contracts';
import {
  calculateOrderQuote,
  collectOmittedPageSelectionAssetIds,
  PricingMatrix,
  validateMultiPageSelectionConfirmation,
} from '@snapprint/domain';
import { authenticateCustomerSession, verifyStudioSessionOwnership } from './asset-auth.js';
import type { AppConfig } from './config.js';
import { prepareOrderAdmission } from './repositories/printer-allowance.repository.js';
import { buildSmartPaperQuote, SmartPaperOrderError } from './smart-paper-order.js';

import { measureStorefront, traceStorefront } from './storefront-performance.js';

const sendQuoteError = (reply: FastifyReply, status: number, code: string, message: string) =>
  reply.status(status).send({ statusCode: status, code, message });

export async function registerCustomerOrderQuoteRoute(
  app: FastifyInstance,
  config: AppConfig,
  getDb: () => Db
): Promise<void> {
  app.post<{ Params: { slug: string; sessionId: string } }>(
    '/public/studios/:slug/sessions/:sessionId/quote',
    (request, reply) =>
      traceStorefront(request, 'order.quote', async () => {
        const session = authenticateCustomerSession(request, reply, config.sessionSecret);
        if (!session) return;

        const db = getDb();
        const studio = await verifyStudioSessionOwnership(
          db,
          request.params.slug,
          session.studioId,
          reply
        );
        if (!studio) return;

        const omittedPageSelectionAssetIds = collectOmittedPageSelectionAssetIds(request.body);
        const bodyResult = QuoteRequestSchema.safeParse(request.body);
        if (!bodyResult.success) {
          return sendQuoteError(reply, 400, 'VALIDATION_ERROR', 'Invalid payload.');
        }

        const admission = await measureStorefront('mongo_and_pricing.admission', () =>
          prepareOrderAdmission(
            db,
            studio.id,
            session.sessionId,
            bodyResult.data.items,
            studio.settings.printRates
          )
        );
        if (admission.error) {
          return sendQuoteError(
            reply,
            admission.error.status,
            admission.error.code,
            admission.error.message
          );
        }
        const omittedErr = validateMultiPageSelectionConfirmation(
          admission.items!,
          omittedPageSelectionAssetIds
        );
        if (omittedErr) {
          return sendQuoteError(reply, 400, 'VALIDATION_ERROR', omittedErr);
        }

        try {
          const rates = (admission.rates ?? studio.settings.printRates) as
            | PricingMatrix
            | undefined;
          const layout = bodyResult.data.smartPaperLayout;
          const quote = layout
            ? await measureStorefront('pricing.smart_paper', () =>
                buildSmartPaperQuote(db, studio.id, admission.items!, layout, rates)
              )
            : await measureStorefront('pricing.document', () =>
                calculateOrderQuote({ items: [...admission.items!], rates })
              );
          return reply.status(200).send(QuoteResponseSchema.parse(quote));
        } catch (error) {
          if (error instanceof SmartPaperOrderError) {
            return sendQuoteError(reply, error.statusCode, error.code, error.message);
          }
          const message = error instanceof Error ? error.message : 'Failed to calculate quotation.';
          return sendQuoteError(reply, 400, 'PRICING_CALCULATION_ERROR', message);
        }
      })
  );
}
