import { FastifyPluginAsync } from 'fastify';
import { Db } from 'mongodb';
import {
  OperatorStudiosResponseSchema,
  PaperSizeSchema,
  StudioDetailsResponseSchema,
  StudioSchema,
  UpdateStudioSettingsRequestSchema,
} from '@snapprint/contracts';
import { resolveStudioPaymentFlags, validateExplicitPaymentFlags } from '@snapprint/domain';
import { getDb } from './db.js';
import { requireOperatorAuth, requireStudioPermission } from './plugins/authorization.js';
import {
  findStudioDocumentById,
  findStudiosByIds,
  updateStudioSettings,
} from './repositories/studio.repository.js';
import { PrintRatesValidationError } from './repositories/studio-payment-sync.js';

export interface StudioRouteOptions {
  db?: Db;
}

const ALLOWED_COLOR_MODES = new Set(['black_and_white', 'color']);

export const studioRoutes: FastifyPluginAsync<StudioRouteOptions> = async (app, opts) => {
  const getEffectiveDb = (): Db => opts?.db ?? getDb();

  // GET /operator/studios - List studios accessible to the authenticated operator
  app.get(
    '/operator/studios',
    { preHandler: [requireOperatorAuth(getEffectiveDb)] },
    async (request, reply) => {
      const db = getEffectiveDb();
      const operator = request.operator!;

      const studioIds = operator.memberships
        .map((m) => m.studioId)
        .filter((id): id is string => Boolean(id));

      const studios = await findStudiosByIds(db, studioIds);

      const result = studios.map((studio) => {
        const membership = operator.memberships.find((m) => m.studioId === studio.id);
        return {
          studio,
          role: membership?.role,
          status: membership?.status,
        };
      });

      return reply.status(200).send(OperatorStudiosResponseSchema.parse(result));
    }
  );

  // GET /studios/:studioId - Retrieve studio details (scoped to authorized tenant)
  app.get(
    '/studios/:studioId',
    { preHandler: [requireStudioPermission('view_orders', getEffectiveDb)] },
    async (request, reply) => {
      const operator = request.operator!;
      return reply.status(200).send(
        StudioDetailsResponseSchema.parse({
          studio: operator.studio,
          role: operator.role,
          permissions: operator.permissions,
        })
      );
    }
  );

  // PATCH /studios/:studioId/settings - Update studio settings (manage_studio required)
  app.patch(
    '/studios/:studioId/settings',
    { preHandler: [requireStudioPermission('manage_studio', getEffectiveDb)] },
    async (request, reply) => {
      const db = getEffectiveDb();
      const parseResult = UpdateStudioSettingsRequestSchema.safeParse(request.body);
      if (!parseResult.success) {
        reply.status(400).send({
          statusCode: 400,
          code: 'VALIDATION_ERROR',
          message: 'Invalid studio settings payload',
          issues: parseResult.error.issues,
        });
        return;
      }

      if (parseResult.data.printRates) {
        for (const [size, modes] of Object.entries(parseResult.data.printRates)) {
          if (!PaperSizeSchema.safeParse(size).success) {
            return reply.status(400).send({
              statusCode: 400,
              code: 'INVALID_PAPER_SIZE',
              message: `Unsupported paper size '${size}'. Must be a standard size or custom size (cps_*).`,
            });
          }
          if (modes && typeof modes === 'object') {
            for (const mode of Object.keys(modes)) {
              if (!ALLOWED_COLOR_MODES.has(mode)) {
                return reply.status(400).send({
                  statusCode: 400,
                  code: 'INVALID_PRINT_MODE',
                  message: `Unsupported print mode '${mode}'. Must be black_and_white or color.`,
                });
              }
            }
          }
        }
      }

      if (
        parseResult.data.counterPaymentEnabled !== undefined ||
        parseResult.data.onlinePaymentEnabled !== undefined
      ) {
        const currentDoc = await findStudioDocumentById(db, request.studioId!);
        if (!currentDoc) {
          return reply.status(404).send({
            statusCode: 404,
            code: 'STUDIO_NOT_FOUND',
            message: 'Studio not found.',
          });
        }
        const curFlags = resolveStudioPaymentFlags(currentDoc);
        const check = validateExplicitPaymentFlags({
          counterEnabled: parseResult.data.counterPaymentEnabled ?? curFlags.enableCounterPayment,
          onlineEnabled: parseResult.data.onlinePaymentEnabled ?? curFlags.enableOnlinePayment,
          isRazorpayConfirmed: currentDoc.payment
            ? Boolean(currentDoc.payment.isRazorpayConfirmed)
            : undefined,
        });
        if (!check.valid) {
          return reply
            .status(400)
            .send({ statusCode: 400, code: check.code, message: check.message });
        }
      }

      try {
        const updated = await updateStudioSettings(db, request.studioId!, parseResult.data);
        if (!updated) {
          return reply.status(404).send({
            statusCode: 404,
            code: 'STUDIO_NOT_FOUND',
            message: 'Studio not found.',
          });
        }
        return reply.status(200).send(StudioSchema.parse(updated));
      } catch (err) {
        if (err instanceof PrintRatesValidationError) {
          return reply.status(400).send({
            statusCode: 400,
            code: 'VALIDATION_ERROR',
            message: err.message,
            issues: err.issues,
          });
        }
        throw err;
      }
    }
  );
};
