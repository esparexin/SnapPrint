import type { PhotoAsset } from '@snapprint/contracts';
import sharp from 'sharp';
import { expect } from 'vitest';
import { createTestApp, seedTestStudio } from './auth-test-helper.js';

export const studioId = 'studio_mixed_images';
const slug = 'studio-mixed-images-slug';
const rates = {
  A4: {
    color: { singleSidedMinor: 500, doubleSidedMinor: 800 },
    black_and_white: { singleSidedMinor: 200, doubleSidedMinor: 300 },
  },
};
async function startSession(ctx: Awaited<ReturnType<typeof createTestApp>>) {
  const res = await ctx.app.inject({ method: 'POST', url: `/public/studios/${slug}/sessions` });
  expect(res.statusCode).toBe(201);
  const { session, token } = res.json();
  const base = `/public/studios/${slug}/sessions/${session.sessionId}`;
  const headers = { 'x-session-token': token };
  const call = (path: 'quote' | 'orders', payload: object) =>
    ctx.app.inject({ method: 'POST', url: `${base}/${path}`, headers, payload });
  async function upload(filename: string): Promise<PhotoAsset> {
    const png = await sharp({
      create: { width: 180, height: 120, channels: 3, background: '#3979bf' },
    })
      .png()
      .toBuffer();
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(png)], { type: 'image/png' }), filename);
    const req = new Request('https://test.invalid', { method: 'POST', body: form });
    const response = await ctx.app.inject({
      method: 'POST',
      url: `${base}/assets/upload`,
      headers: { ...headers, 'content-type': req.headers.get('content-type')! },
      payload: Buffer.from(await req.arrayBuffer()),
    });
    expect(response.statusCode).toBe(201);
    return response.json();
  }
  return { call, upload };
}

export async function setupMixedImageOrder() {
  const ctx = await createTestApp();
  await seedTestStudio(ctx, studioId);
  const now = new Date();
  await Promise.all([
    ctx.db.collection('studios').updateOne(
      { id: studioId },
      {
        $set: { isAcceptingOrders: true, settings: { currency: 'INR', printRates: rates } },
      }
    ),
    ctx.db.collection('studio_printers').insertOne({
      id: 'printer_mixed_images',
      studioId,
      name: 'Fixture A4',
      driverName: 'Test',
      role: 'primary',
      isEnabled: true,
      isColorSupported: true,
      supportedPaperSizes: ['A4'],
      duplexSupport: 'supported',
      supportedDuplexSizes: ['A4'],
      capabilityProvenance: 'verified',
      status: 'online',
      isDefaultOsPrinter: true,
      lastSeenAt: now,
      createdAt: now,
      updatedAt: now,
    }),
    ctx.db.collection('agent_devices').insertOne({
      deviceId: 'device_mixed_images',
      studioId,
      status: 'active',
      lastHeartbeatAt: now,
    }),
    ctx.db.collection('subscriptions').insertOne({
      studioId,
      plan: 'monthly',
      status: 'active',
      startsAt: new Date(now.getTime() - 86_400_000),
      expiresAt: new Date(now.getTime() + 30 * 86_400_000),
      updatedAt: now,
    }),
  ]);
  return { ctx, ...(await startSession(ctx)), anotherSession: () => startSession(ctx) };
}
