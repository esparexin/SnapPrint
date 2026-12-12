import { randomUUID } from 'node:crypto';
import multipart from '@fastify/multipart';
import Fastify from 'fastify';
import { OrderSubmissionRequestSchema, StudioSchema, UploadLimits } from '@snapprint/contracts';
import sharp from 'sharp';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assetRoutes } from './asset-routes.js';
import { loadConfig } from './config.js';
import { ensureIndexes } from './db.js';
import { executeCustomerOrderSubmission } from './order-submission-helper.js';
import {
  createPhotoAssetRecord,
  listDraftPhotoAssetsBySession,
} from './repositories/photo-asset.repository.js';
import { signSessionToken } from './session-token.js';
import { MemoryStorageService } from './storage/storage-service.js';
import {
  createRealMongoTestContext,
  stopSharedTestMongoServer,
  type RealMongoTestContext,
} from './test-mongo-helper.js';
const studio = StudioSchema.parse({
  id: 'studio_performance_test',
  slug: 'storefront-performance',
  name: 'Storefront Performance Test',
  status: 'active',
  settings: { currency: 'INR', autoApproveOrders: false, paymentPolicy: 'pay_at_counter' },
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
});
const sessionId = 'sess_performance_1234567890';
const sourceId = 'source_performance_1234567';
let ctx: RealMongoTestContext;
let png: Buffer;
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
async function draft(storage: MemoryStorageService) {
  const storageKey = 'generated-test/source.png';
  await storage.put(storageKey, png, 'image/png');
  await createPhotoAssetRecord(ctx.db, {
    assetId: sourceId,
    studioId: studio.id,
    sessionId,
    originalFilename: 'source.png',
    fileSizeBytes: png.byteLength,
    mimeType: 'image/png',
    storageKey,
    pageCount: 1,
    createdAt: new Date().toISOString(),
  });
  return OrderSubmissionRequestSchema.parse({
    idempotencyKey: randomUUID(),
    items: [{ assetId: sourceId, paperSize: 'A4', pageSelection: '1' }],
    smartPaperLayout: {
      version: 1,
      paperSize: 'A4',
      paperWidthMm: 210,
      paperHeightMm: 297,
      colorMode: 'black_and_white',
      sides: 'single_sided',
      copies: 3,
      sources: [{ assetId: sourceId, pageSelection: '1', copies: 1 }],
      placements: [
        {
          assetId: sourceId,
          pageNumber: 1,
          sourceCopyNumber: 1,
          sheetNumber: 1,
          side: 'front',
          xMm: 10,
          yMm: 10,
          widthMm: 80,
          heightMm: 60,
          rotationDegrees: 90,
          dimensionsConfirmed: true,
        },
      ],
    },
  });
}
describe('Storefront performance concurrency on MongoDB', () => {
  beforeEach(async () => {
    ctx = await createRealMongoTestContext();
    await ensureIndexes(ctx.db);
    await ctx.db.collection('studios').insertOne({
      ...studio,
      createdAt: new Date(studio.createdAt),
      updatedAt: new Date(studio.updatedAt),
    });
    png = await sharp({ create: { width: 80, height: 60, channels: 3, background: 'navy' } })
      .png()
      .toBuffer();
  });
  afterEach(() => ctx?.cleanup());
  afterAll(stopSharedTestMongoServer);
  it('rejects concurrent composition, persists one order, and reuses identical bytes per copy', async () => {
    const app = Fastify();
    const storage = new MemoryStorageService();
    const payload = await draft(storage);
    const started = deferred();
    const resume = deferred();
    const read = storage.get.bind(storage);
    const put = vi.spyOn(storage, 'put');
    vi.spyOn(storage, 'get').mockImplementation(async (key) => {
      started.resolve();
      await resume.promise;
      return read(key);
    });
    const submit = (request = payload) =>
      executeCustomerOrderSubmission({
        db: ctx.db,
        storage,
        log: app.log,
        studio,
        sessionId,
        payload: request,
      });
    const winning = submit();
    try {
      await Promise.race([
        started.promise,
        winning.then(() => {
          throw Error('Composition never started');
        }),
      ]);
      expect(await submit()).toMatchObject({
        ok: false,
        status: 409,
        code: 'ORDER_SUBMISSION_IN_PROGRESS',
      });
    } finally {
      resume.resolve();
    }
    const result = await winning;
    if (!result.ok || result.status !== 201) throw Error('Order was not created');
    expect(put).toHaveBeenCalledTimes(3);
    expect(new Set(put.mock.calls.map(([, bytes]) => bytes)).size).toBe(1);
    expect(new Set(result.order.items.map((item) => item.assetId)).size).toBe(3);
    expect(new Set(result.order.items.map((item) => item.outputHashSha256)).size).toBe(1);
    expect(await submit()).toMatchObject({ status: 200, order: { orderId: result.order.orderId } });
    expect(await submit({ ...payload, notes: 'different order' })).toMatchObject({
      status: 409,
      code: 'IDEMPOTENCY_CONFLICT',
    });
    expect(await ctx.db.collection('orders').countDocuments({ studioId: studio.id })).toBe(1);
    expect(await listDraftPhotoAssetsBySession(ctx.db, studio.id, sessionId)).toEqual([]);
  });
  it('cleans all tracked outputs after a storage acknowledgement failure and permits replay', async () => {
    const app = Fastify();
    const storage = new MemoryStorageService();
    const payload = await draft(storage);
    const put = storage.put.bind(storage);
    const observed: string[] = [];
    const failOnce = vi.spyOn(storage, 'put').mockImplementation(async (key, bytes, mime) => {
      observed.push(key);
      const first = observed.length === 1;
      await put(key, bytes, mime);
      if (first) throw new Error('Storage acknowledgement lost');
    });
    const submit = () =>
      executeCustomerOrderSubmission({
        db: ctx.db,
        storage,
        log: app.log,
        studio,
        sessionId,
        payload,
      });
    await expect(submit()).rejects.toThrow('Storage acknowledgement lost');
    expect(observed).toHaveLength(3);
    for (const key of observed) expect(await storage.get(key)).toBeNull();
    expect(await ctx.db.collection('photo_assets').countDocuments({ studioId: studio.id })).toBe(1);
    failOnce.mockRestore();
    await expect(submit()).resolves.toMatchObject({ status: 201 });
  });
  it('enforces the upload quota under concurrency and revalidates a restored preview without reading storage', async () => {
    const app = Fastify();
    const config = loadConfig();
    const storage = new MemoryStorageService();
    const put = vi.spyOn(storage, 'put');
    const get = vi.spyOn(storage, 'get');
    await app.register(multipart);
    await app.register(assetRoutes, { db: ctx.db, config, storage });
    const token = signSessionToken(
      {
        sessionId,
        studioId: studio.id,
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      },
      config.sessionSecret
    );
    const auth = { authorization: `Bearer ${token}` };
    const base = `/public/studios/${studio.slug}/sessions/${sessionId}/assets`;
    await ctx.db.collection('photo_assets').insertMany(
      Array.from({ length: UploadLimits.maxFilesPerSession - 1 }, () => ({
        studioId: studio.id,
        sessionId,
        assetId: randomUUID(),
        deletionStatus: 'active',
      }))
    );
    const upload = (id: string) =>
      app.inject({
        method: 'POST',
        url: `${base}/upload?assetId=${id}`,
        headers: { ...auth, 'content-type': 'multipart/form-data; boundary=audit' },
        payload: Buffer.concat([
          Buffer.from(
            '--audit\r\nContent-Disposition: form-data; name="file"; filename="source.png"\r\nContent-Type: image/png\r\n\r\n'
          ),
          png,
          Buffer.from('\r\n--audit--\r\n'),
        ]),
      });
    const ids = [randomUUID(), randomUUID()];
    try {
      const results = await Promise.all(ids.map(upload));
      expect(results.map((r) => r.statusCode).sort()).toEqual([201, 400]);
      const id = ids[results.findIndex((r) => r.statusCode === 201)]!;
      expect((await upload(id)).statusCode).toBe(201);
      expect(put).toHaveBeenCalledTimes(1);
      const url = `${base}/${id}/preview`;
      const preview = await app.inject({ url, headers: auth });
      expect(preview.statusCode).toBe(200);
      const headers = { ...auth, 'if-none-match': String(preview.headers.etag) };
      expect((await app.inject({ url, headers })).statusCode).toBe(304);
      expect(get).toHaveBeenCalledTimes(1);
      expect(
        (await app.inject({ url, headers: { 'if-none-match': headers['if-none-match'] } }))
          .statusCode
      ).toBe(401);
      await ctx.db
        .collection('photo_assets')
        .updateOne(
          { studioId: studio.id, sessionId, assetId: id },
          { $set: { expiresAt: new Date(0) } }
        );
      expect((await app.inject({ url, headers })).statusCode).toBe(410);
      expect(get).toHaveBeenCalledTimes(1);
    } finally {
      await app.close();
    }
  });
});
