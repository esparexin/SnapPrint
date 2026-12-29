import { FastifyPluginAsync } from 'fastify';
import { Db } from 'mongodb';
import {
  CloseUserAccountRequestSchema,
  CloseUserAccountResponseSchema,
  UpdateUserProfileRequestSchema,
  UpdateUserProfileResponseSchema,
} from '@snapprint/contracts';
import { checkCsrfOrigin, clearOperatorSessionCookie } from './auth-utils.js';
import { AppConfig, loadConfig } from './config.js';
import { getDb } from './db.js';
import { requireOperatorAuth } from './plugins/authorization.js';
import { closeUserAccount, updateUserProfile } from './repositories/user-profile.repository.js';

export interface UserProfileRouteOptions {
  db?: Db;
  config?: AppConfig;
}

export const userProfileRoutes: FastifyPluginAsync<UserProfileRouteOptions> = async (app, opts) => {
  const getEffectiveDb = (): Db => opts?.db ?? getDb();
  const getEffectiveConfig = (): AppConfig => opts?.config ?? loadConfig();

  // PATCH /auth/profile - Updates name, email, phone, or address for authenticated operator
  app.patch(
    '/auth/profile',
    { preHandler: [requireOperatorAuth(getEffectiveDb)] },
    async (request, reply) => {
      const config = getEffectiveConfig();
      if (!checkCsrfOrigin(request.headers.origin, config.corsAllowedOrigins, reply)) return;

      if (
        request.body &&
        typeof request.body === 'object' &&
        'email' in (request.body as Record<string, unknown>)
      ) {
        return reply.status(400).send({
          statusCode: 400,
          code: 'EMAIL_CHANGE_VERIFICATION_REQUIRED',
          message:
            'Login email cannot be changed directly. Please use the OTP-verified email replacement workflow.',
        });
      }

      const parseResult = UpdateUserProfileRequestSchema.safeParse(request.body);
      if (!parseResult.success) {
        return reply.status(400).send({
          statusCode: 400,
          code: 'VALIDATION_ERROR',
          message: 'Invalid profile update payload',
          issues: parseResult.error.issues,
        });
      }

      const operator = request.operator!;
      const db = getEffectiveDb();

      try {
        const updatedUser = await updateUserProfile(db, operator.user.id, parseResult.data);
        return reply.status(200).send(UpdateUserProfileResponseSchema.parse({ user: updatedUser }));
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to update profile';
        if (message.includes('ACCOUNT_LOCKED')) {
          return reply.status(403).send({
            statusCode: 403,
            code: 'ACCOUNT_LOCKED',
            message: 'Account is temporarily locked. Please try again later.',
          });
        }
        if (message.includes('USER_NOT_FOUND')) {
          return reply.status(404).send({
            statusCode: 404,
            code: 'USER_NOT_FOUND',
            message: 'Operator account not found or is inactive.',
          });
        }
        return reply.status(400).send({
          statusCode: 400,
          code: 'PROFILE_UPDATE_FAILED',
          message,
        });
      }
    }
  );

  // POST /auth/profile/close-account - Closes operator account and revokes active sessions
  app.post(
    '/auth/profile/close-account',
    { preHandler: [requireOperatorAuth(getEffectiveDb)] },
    async (request, reply) => {
      const config = getEffectiveConfig();
      if (!checkCsrfOrigin(request.headers.origin, config.corsAllowedOrigins, reply)) return;

      const parseResult = CloseUserAccountRequestSchema.safeParse(request.body);
      if (!parseResult.success) {
        return reply.status(400).send({
          statusCode: 400,
          code: 'VALIDATION_ERROR',
          message: 'Invalid account closure request. Confirmation phrase must match exactly.',
          issues: parseResult.error.issues,
        });
      }

      const operator = request.operator!;
      const db = getEffectiveDb();

      try {
        await closeUserAccount(db, operator.user.id, operator.user.id, parseResult.data.reason);
        clearOperatorSessionCookie(reply, Boolean(config.cookieSecure));
        return reply.status(200).send(
          CloseUserAccountResponseSchema.parse({
            statusCode: 200,
            message: 'Account closed successfully',
          })
        );
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Account closure failed';
        if (message.includes('ACCOUNT_ALREADY_CLOSED')) {
          return reply.status(409).send({
            statusCode: 409,
            code: 'ACCOUNT_ALREADY_CLOSED',
            message: 'Account is already closed or does not exist.',
          });
        }
        if (message.includes('ACCOUNT_CLOSURE_PREVENTED')) {
          return reply.status(409).send({
            statusCode: 409,
            code: 'ACCOUNT_CLOSURE_PREVENTED',
            message,
          });
        }
        return reply.status(400).send({
          statusCode: 400,
          code: 'CLOSURE_FAILED',
          message,
        });
      }
    }
  );
};
