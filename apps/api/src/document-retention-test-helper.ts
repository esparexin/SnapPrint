import { calculateDocumentExpiry } from '@snapprint/domain';
import { hashPassword } from '@snapprint/domain/server';
import { createTestApp } from './auth-test-helper.js';

export async function seedRetentionEnv() {
  const ctx = await createTestApp();
  const studioId = 'std_retention_1';
  const slug = 'retention-studio';
  const userId = 'usr_retention_owner';
  const hash = await hashPassword('Password123!');

  ctx.users.push({
    id: userId,
    email: 'owner@retention.test',
    name: 'Retention Owner',
    passwordHash: hash,
    status: 'active',
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  ctx.studios.push({
    id: studioId,
    slug,
    name: 'Retention Studio',
    status: 'active',
    settings: { currency: 'INR', autoApproveOrders: false, paymentPolicy: 'pay_at_counter' },
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  ctx.memberships.push({
    userId,
    studioId,
    role: 'studio_owner',
    status: 'active',
    createdAt: new Date(),
  });
  await ctx.db.collection('subscriptions').insertOne({
    studioId,
    plan: 'quarterly',
    status: 'active',
    startsAt: new Date(),
    expiresAt: new Date(Date.now() + 86_400_000 * 30),
    updatedAt: new Date(),
  });
  await ctx.db.collection('agent_devices').insertOne({
    deviceId: 'dev_ret_1',
    studioId,
    deviceToken: 'tok_ret_dev_1',
    hostname: 'WS-RET',
    osPlatform: 'win32',
    agentVersion: '1.0.0',
    status: 'active',
    lastHeartbeatAt: new Date(),
    createdAt: new Date(),
  });
  await ctx.db.collection('studio_printers').insertOne({
    id: 'prn_ret_bw',
    studioId,
    name: 'HP LaserJet',
    driverName: 'HP',
    role: 'primary',
    isColorSupported: false,
    supportedPaperSizes: ['A4'],
    duplexSupport: 'supported',
    supportedDuplexSizes: ['A4'],
    status: 'online',
    isEnabled: true,
    isOsInstalled: true,
    lastSeenAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  const loginRes = await ctx.app.inject({
    method: 'POST',
    url: '/auth/login',
    payload: { email: 'owner@retention.test', password: 'Password123!' },
  });
  const cookie = loginRes.cookies[0]!;
  const sessRes = await ctx.app.inject({ method: 'POST', url: `/public/studios/${slug}/sessions` });
  const sessJson = sessRes.json();

  return {
    ...ctx,
    studioId,
    slug,
    cookie,
    sessionId: sessJson.session.sessionId as string,
    token: sessJson.token as string,
  };
}

export function makeRetentionAsset(
  studioId: string,
  sessionId: string,
  assetId: string,
  uploadedAt: Date,
  filename = 'doc.pdf'
) {
  return {
    assetId,
    studioId,
    sessionId,
    originalFilename: filename,
    mimeType: 'application/pdf' as const,
    fileSizeBytes: 120,
    pageCount: 2,
    storageKey: `studios/${studioId}/sessions/${sessionId}/${assetId}/${filename}`,
    createdAt: uploadedAt,
    expiresAt: calculateDocumentExpiry(uploadedAt),
    deletionStatus: 'active' as const,
    deletionAttempts: 0,
  };
}

export function makeRetentionOrderItem(assetId: string, filename = 'doc.pdf') {
  return {
    assetId,
    filename,
    paperSize: 'A4' as const,
    colorMode: 'black_and_white' as const,
    sides: 'single_sided' as const,
    orientation: 'portrait' as const,
    scaling: 'fit_to_page' as const,
    pageSelection: 'all',
    copies: 1,
    documentPageCount: 1,
    selectedPagesCount: 1,
    sheetsCount: 1,
    unitPriceMinor: 100,
    subtotalMinor: 100,
  };
}
