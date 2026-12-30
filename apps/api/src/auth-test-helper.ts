import fastify, { FastifyInstance } from 'fastify';
import fastifyCookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import { hashPassword } from '@snapprint/domain/server';
import { assetRoutes } from './asset-routes.js';
import { authLoginOtpRoutes } from './auth-login-otp-routes.js';
import { authRegistrationRoutes } from './auth-registration-routes.js';
import { authRoutes } from './auth.js';
import { AppConfig } from './config.js';
import { DEFAULT_OTP_TTL_MINUTES } from '@snapprint/contracts';
import { MemoryEmailService } from './email/email-service.js';
import { createMockDb, MockCollections } from './mock-db.js';
import { orderRoutes } from './order-routes.js';
import { MockPaymentGatewayService, PaymentGatewayService } from './payment/gateway-service.js';
import { paymentRoutes } from './payment-routes.js';
import { operatorPaymentRoutes } from './payment-routes-operator.js';
import { publicRoutes } from './public-routes.js';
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
import { webhookRoutes } from './webhook-routes.js';
import { MemoryStorageService, StorageService } from './storage/storage-service.js';
import { registerSecurityAndCacheHeaders } from './security-headers.js';

export interface TestAuthContext extends MockCollections {
  app: FastifyInstance;
  db: ReturnType<typeof createMockDb>['db'];
  storage: StorageService;
  gateway: PaymentGatewayService;
  emailService: MemoryEmailService;
}

export async function createTestApp(
  configOverrides?: Partial<AppConfig>,
  gatewayOverride?: PaymentGatewayService
): Promise<TestAuthContext> {
  const mock = createMockDb();
  const storage = new MemoryStorageService();
  const gateway = gatewayOverride ?? new MockPaymentGatewayService();
  const emailService = new MemoryEmailService();

  const testConfig: AppConfig = {
    port: 3001,
    host: '127.0.0.1',
    nodeEnv: 'development',
    mongoUri: 'mongodb://localhost:27017',
    mongoDbName: 'snapprint',
    logLevel: 'fatal',
    sessionSecret: 'test-session-secret-at-least-32-chars-long!',
    cookieSecret: 'test-cookie-secret-at-least-32-chars-long!',
    corsAllowedOrigins: 'http://localhost:3000,https://studio.snapprint.com',
    trustProxy: false,
    cookieSecure: false,
    rateLimitMax: 100,
    rateLimitTimeWindow: '1 minute',
    otpTtlMinutes: DEFAULT_OTP_TTL_MINUTES,
    zeptoMailFromEmail: 'noreply@snapprint.in',
    zeptoMailFromName: 'SnapPrint',
    ...configOverrides,
  };

  const app = fastify();
  app.decorate('authRuntimeConfig', {
    cookieSecure: Boolean(testConfig.cookieSecure),
    corsAllowedOrigins: testConfig.corsAllowedOrigins,
  });
  registerSecurityAndCacheHeaders(app, testConfig.nodeEnv);
  await app.register(fastifyCookie, { secret: testConfig.cookieSecret });
  await app.register(multipart, { limits: { fileSize: 50 * 1024 * 1024 } });
  await app.register(authRoutes, { db: mock.db, config: testConfig });
  await app.register(authRegistrationRoutes, { db: mock.db, config: testConfig, emailService });
  await app.register(authLoginOtpRoutes, { db: mock.db, config: testConfig, emailService });
  await app.register(studioRoutes, { db: mock.db });
  await app.register(studioOnboardingRoutes, { db: mock.db });
  await app.register(studioSettingsRoutes, { db: mock.db, config: testConfig });
  await app.register(studioWorkspaceRoutes, { db: mock.db });
  await app.register(printerRoutes, { db: mock.db, storage });
  await app.register(publicRoutes, { db: mock.db, config: testConfig });
  await app.register(assetRoutes, { db: mock.db, config: testConfig, storage });
  await app.register(orderRoutes, { db: mock.db, config: testConfig, storage });
  await app.register(paymentRoutes, { db: mock.db, config: testConfig, gateway });
  await app.register(operatorPaymentRoutes, { db: mock.db, config: testConfig, gateway });
  await app.register(platformAdminRoutes, { getCustomDb: () => mock.db });
  await app.register(platformAdminSubscriptionsRoutes, { getCustomDb: () => mock.db });
  await app.register(platformAdminPlansRoutes, {
    getCustomDb: () => mock.db,
    config: testConfig,
    emailService,
  });
  await app.register(platformAdminPrinterRoutes, { getCustomDb: () => mock.db });
  await app.register(platformAdminPaperRoutes, { getCustomDb: () => mock.db });
  await app.register(platformAdminReportsRoutes, { getCustomDb: () => mock.db });
  await app.register(platformAdminDeletedUsersRoutes, { getCustomDb: () => mock.db });
  await app.register(userProfileRoutes, { db: mock.db, config: testConfig });
  await app.register(emailChangeRoutes, { db: mock.db, config: testConfig, emailService });
  await app.register(subscriptionRoutes, { db: mock.db, config: testConfig, gateway });
  await app.register(webhookRoutes, { db: mock.db, config: testConfig, gateway });
  await app.ready();

  return {
    app,
    db: mock.db,
    users: mock.users,
    sessions: mock.sessions,
    qrSessions: mock.qrSessions,
    photoAssets: mock.photoAssets,
    memberships: mock.memberships,
    studios: mock.studios,
    orders: mock.orders,
    payments: mock.payments,
    webhookEvents: mock.webhookEvents,
    emailOtps: mock.emailOtps,
    storage,
    gateway,
    emailService,
  };
}

export async function seedTestStudio(ctx: TestAuthContext, studioId = 'studio_test_1') {
  const hash = await hashPassword('Password123!');
  const now = new Date();
  ctx.users.push({
    id: `usr_${studioId}`,
    email: `${studioId}@example.com`,
    name: 'Owner',
    passwordHash: hash,
    status: 'active',
    createdAt: now,
    updatedAt: now,
  });
  ctx.studios.push({
    id: studioId,
    slug: studioId.replace(/_/g, '-') + '-slug',
    name: 'Studio',
    status: 'active',
    settings: { currency: 'INR', maxActivePrinters: 2, autoApproveOrders: false },
    createdAt: now,
    updatedAt: now,
  });
  ctx.memberships.push({
    userId: `usr_${studioId}`,
    studioId,
    role: 'studio_owner',
    status: 'active',
    createdAt: now,
  });
  const login = await ctx.app.inject({
    method: 'POST',
    url: '/auth/login',
    payload: { email: `${studioId}@example.com`, password: 'Password123!' },
  });
  const cookies = { [login.cookies[0]!.name]: login.cookies[0]!.value };
  return { studioId, cookies };
}
