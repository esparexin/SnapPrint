import fastify from 'fastify';
import cors from '@fastify/cors';
import fastifyCookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import { assetRoutes } from './asset-routes.js';
import { authLoginOtpRoutes } from './auth-login-otp-routes.js';
import { authRegistrationRoutes } from './auth-registration-routes.js';
import { authRoutes } from './auth.js';
import { buildCorsOptions } from './cors.js';
import { loadConfig } from './config.js';
import { closeDb, connectDb, getDb } from './db.js';
import { createEmailService } from './email/email-service.js';
import { handleApiError, serializeApiRequest } from './error-handler.js';
import { healthRoutes } from './health.js';
import { buildRateLimitKey } from './rate-limit-key.js';
import { orderRoutes } from './order-routes.js';
import { paymentRoutes } from './payment-routes.js';
import { operatorPaymentRoutes } from './payment-routes-operator.js';
import { publicRoutes } from './public-routes.js';
import { sessionPlugin } from './plugins/session.js';
import { tenantPlugin } from './plugins/tenant.js';
import { studioRoutes } from './studio-routes.js';
import { studioOnboardingRoutes } from './studio-onboarding-routes.js';
import { studioSettingsRoutes } from './studio-settings-routes.js';
import { studioWorkspaceRoutes } from './studio-workspace-routes.js';
import { printerRoutes } from './printer-routes.js';
import { platformAdminRoutes } from './platform-admin-routes.js';
import { platformAdminSubscriptionsRoutes } from './platform-admin-subscriptions-routes.js';
import { platformAdminPlansRoutes } from './platform-admin-plans-routes.js';
import { platformAdminPrinterRoutes } from './platform-admin-printer-routes.js';
import { platformAdminPaperRoutes } from './platform-admin-paper-routes.js';
import { platformAdminReportsRoutes } from './platform-admin-reports-routes.js';
import { platformAdminDeletedUsersRoutes } from './platform-admin-deleted-users-routes.js';
import { userProfileRoutes } from './user-profile-routes.js';
import { emailChangeRoutes } from './email-change-routes.js';
import { subscriptionRoutes } from './subscription-routes.js';
import { initializeStorageService, getStorageService } from './storage/storage-service.js';
import { createDocumentCleanupWorker } from './document-cleanup-worker.js';
import { registerSecurityAndCacheHeaders } from './security-headers.js';
import { webhookRoutes } from './webhook-routes.js';
import { nativeServiceDownloadRoutes } from './native-service-download-routes.js';
import { operatorEventsRoutes } from './operator-events-routes.js';

const config = loadConfig();
initializeStorageService(config);

const app = fastify({
  trustProxy: config.trustProxy,
  logger: {
    level: config.logLevel,
    serializers: { req: serializeApiRequest },
    redact: [
      'req.headers.authorization',
      'req.headers["x-session-token"]',
      'req.headers["x-api-key"]',
      'req.headers.cookie',
    ],
  },
});

const emailService = createEmailService(config, app.log);

app.setErrorHandler(handleApiError);

app.decorate('authRuntimeConfig', {
  cookieSecure: Boolean(config.cookieSecure),
  corsAllowedOrigins: config.corsAllowedOrigins,
});

registerSecurityAndCacheHeaders(app, config.nodeEnv);

app.register(cors, buildCorsOptions(config.corsAllowedOrigins));

app.register(rateLimit, {
  max: config.rateLimitMax,
  timeWindow: config.rateLimitTimeWindow,
  keyGenerator: buildRateLimitKey,
  allowList: (req) => {
    const path = req.url.split('?')[0] ?? req.url;
    return path === '/health' || path === '/ready' || /^\/studios\/[^/]+\/events$/.test(path);
  },
  errorResponseBuilder: (_req, context) => ({
    statusCode: 429,
    code: 'RATE_LIMIT_EXCEEDED',
    message: `Rate limit exceeded. Maximum ${context.max} requests per ${context.after}. Please try again later.`,
  }),
});

app.register(fastifyCookie, {
  secret: config.cookieSecret,
  hook: 'onRequest',
});

app.register(multipart, {
  limits: {
    fileSize: 50 * 1024 * 1024,
    files: 1,
  },
});

app.register(tenantPlugin);
app.register(sessionPlugin, { sessionSecret: config.sessionSecret });
app.register(healthRoutes);
app.register(authRoutes);
app.register(authRegistrationRoutes, { emailService });
app.register(authLoginOtpRoutes, { emailService });
app.register(studioRoutes);
app.register(studioOnboardingRoutes);
app.register(studioSettingsRoutes);
app.register(studioWorkspaceRoutes);
app.register(printerRoutes);
app.register(publicRoutes);
app.register(assetRoutes);
app.register(orderRoutes);
app.register(paymentRoutes);
app.register(operatorPaymentRoutes);
app.register(platformAdminRoutes);
app.register(platformAdminSubscriptionsRoutes);
app.register(platformAdminPlansRoutes, { emailService });
app.register(platformAdminPrinterRoutes);
app.register(platformAdminPaperRoutes);
app.register(platformAdminReportsRoutes);
app.register(platformAdminDeletedUsersRoutes);
app.register(userProfileRoutes);
app.register(emailChangeRoutes, { emailService });
app.register(subscriptionRoutes);
app.register(webhookRoutes);
app.register(nativeServiceDownloadRoutes);
app.register(operatorEventsRoutes);

const cleanupWorker = createDocumentCleanupWorker({
  getDb,
  getStorage: getStorageService,
  log: app.log,
  enabled: config.documentCleanupEnabled !== false,
});

const signals = ['SIGINT', 'SIGTERM'] as const;

async function start() {
  try {
    if (config.mongoUri) {
      app.log.info({ db: config.mongoDbName }, 'connecting to mongodb...');
      await connectDb(config.mongoUri, config.mongoDbName);
      app.log.info('mongodb connected and indexes ensured');
    } else {
      app.log.warn('MONGODB_URI not provided; starting without persistent database connection');
    }

    await app.listen({ port: config.port, host: config.host });
    app.log.info({ port: config.port, host: config.host }, 'snapprint api started');
    if (config.mongoUri) {
      cleanupWorker.start();
    }
  } catch (error) {
    app.log.error(error, 'failed to start api');
    process.exit(1);
  }
}

for (const signal of signals) {
  process.on(signal, async () => {
    app.log.info({ signal }, 'shutting down');
    try {
      await cleanupWorker.stop();
      await app.close();
      await closeDb();
    } catch (error) {
      app.log.error(error, 'error during shutdown');
      process.exit(1);
    }
    process.exit(0);
  });
}

start();
