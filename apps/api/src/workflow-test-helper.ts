import { expect } from 'vitest';
import { hashPassword } from '@snapprint/domain/server';
import { createTestApp } from './auth-test-helper.js';
import { signSessionToken } from './session-token.js';

export async function seedWorkflowEnv() {
  const ctx = await createTestApp();
  const studioId = 'studio_wf_reg';
  const slug = 'wf-reg-studio';
  const sessionId = 'sess_wf_reg_1234567890abcdef';
  const assetId = 'asset_wf_reg_1234567890abcdef';
  const expiresAt = new Date(Date.now() + 7200000).toISOString();
  const passwordHash = await hashPassword('Password123!');
  const now = new Date();

  ctx.studios.push({
    id: studioId,
    slug,
    name: 'Workflow Test Studio',
    status: 'active',
    settings: {
      currency: 'INR',
      maxActivePrinters: 2,
      autoApproveOrders: false,
      paymentPolicy: 'pay_at_counter',
      isAcceptingOrders: true,
    },
    createdAt: now,
    updatedAt: now,
  });
  ctx.qrSessions.push({
    sessionId,
    studioId,
    status: 'active',
    createdAt: now,
    expiresAt: new Date(expiresAt),
  });
  ctx.photoAssets.push({
    assetId,
    studioId,
    sessionId,
    originalFilename: 'doc.pdf',
    mimeType: 'application/pdf',
    fileSizeBytes: 1024,
    pageCount: 2,
    storageKey: `studios/${studioId}/sessions/${sessionId}/${assetId}/doc.pdf`,
    createdAt: now,
  });
  await ctx.db.collection('subscriptions').insertOne({
    studioId,
    plan: 'quarterly',
    status: 'active',
    startsAt: now,
    expiresAt: new Date(Date.now() + 86400000 * 30),
    updatedAt: now,
  });
  await ctx.db.collection('agent_devices').insertOne({
    deviceId: 'dev_wf_01',
    studioId,
    hostname: 'WF-PC',
    osPlatform: 'win32',
    agentVersion: '0.2.1',
    deviceToken: 'dvt_wf_01',
    status: 'active',
    lastHeartbeatAt: now,
    createdAt: now,
  });
  await ctx.db.collection('studio_printers').insertOne({
    id: 'prn_wf_bw',
    studioId,
    deviceId: 'dev_wf_01',
    name: 'Laser B&W',
    role: 'active_bw',
    isColorSupported: false,
    supportedPaperSizes: ['A4'],
    duplexSupport: 'supported',
    supportedDuplexSizes: ['A4'],
    capabilityProvenance: 'driver_query',
    status: 'online',
    isDefaultOsPrinter: true,
    lastSeenAt: now,
    createdAt: now,
    updatedAt: now,
  });
  ctx.users.push({
    id: 'usr_wf_owner',
    email: 'owner@wf-reg.example',
    name: 'WF Owner',
    passwordHash,
    status: 'active',
    createdAt: now,
    updatedAt: now,
  });
  ctx.memberships.push({
    userId: 'usr_wf_owner',
    studioId,
    role: 'studio_owner',
    status: 'active',
    createdAt: now,
  });
  const loginRes = await ctx.app.inject({
    method: 'POST',
    url: '/auth/login',
    payload: { email: 'owner@wf-reg.example', password: 'Password123!' },
  });
  const c = loginRes.cookies[0]!;
  const cookies = { [c.name]: c.value };
  const token = signSessionToken(
    { sessionId, studioId, expiresAt },
    'test-session-secret-at-least-32-chars-long!'
  );
  return { ctx, studioId, slug, sessionId, assetId, cookies, token };
}

export async function createWorkflowSampleOrder(
  ctx: Awaited<ReturnType<typeof createTestApp>>,
  slug: string,
  sessionId: string,
  token: string,
  assetId: string,
  idempotencyKey: string
) {
  const res = await ctx.app.inject({
    method: 'POST',
    url: `/public/studios/${slug}/sessions/${sessionId}/orders`,
    headers: { authorization: `Bearer ${token}` },
    payload: {
      idempotencyKey,
      customerName: 'Test Customer',
      customerPhone: '9988776655',
      items: [
        {
          assetId,
          paperSize: 'A4',
          colorMode: 'black_and_white',
          sides: 'single_sided',
          orientation: 'portrait',
          scaling: 'fit_to_page',
          pageSelection: 'all',
          copies: 1,
        },
      ],
    },
  });
  expect(res.statusCode).toBe(201);
  return res.json();
}
