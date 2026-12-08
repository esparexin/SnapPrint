import { FastifyPluginAsync } from 'fastify';
import { Db } from 'mongodb';
import { AppConfig, loadConfig } from './config.js';
import { getDb } from './db.js';
import { createEmailChangeHandlers } from './email-change-handlers.js';
import { createEmailService, EmailService } from './email/email-service.js';
import { requireOperatorAuth } from './plugins/authorization.js';

export interface EmailChangeRouteOptions {
  db?: Db;
  config?: AppConfig;
  emailService?: EmailService;
}

const OTP_RATE_LIMIT = { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } };

export const emailChangeRoutes: FastifyPluginAsync<EmailChangeRouteOptions> = async (app, opts) => {
  const getEffectiveDb = (): Db => opts?.db ?? getDb();
  const getEffectiveConfig = (): AppConfig => opts?.config ?? loadConfig();
  const getEffectiveEmail = (): EmailService =>
    opts?.emailService ?? createEmailService(getEffectiveConfig());

  const auth = requireOperatorAuth(getEffectiveDb);
  const handlers = createEmailChangeHandlers({
    getDb: getEffectiveDb,
    getConfig: getEffectiveConfig,
    getEmailService: getEffectiveEmail,
  });

  app.post(
    '/auth/profile/email-change/request-current',
    { ...OTP_RATE_LIMIT, preHandler: [auth] },
    handlers.requestCurrent
  );
  app.post(
    '/auth/profile/email-change/verify-current',
    { preHandler: [auth] },
    handlers.verifyCurrent
  );
  app.post(
    '/auth/profile/email-change/request-new',
    { ...OTP_RATE_LIMIT, preHandler: [auth] },
    handlers.requestNew
  );
  app.post('/auth/profile/email-change/confirm', { preHandler: [auth] }, handlers.confirm);
  app.post('/auth/profile/email-change/cancel', { preHandler: [auth] }, handlers.cancel);
};
