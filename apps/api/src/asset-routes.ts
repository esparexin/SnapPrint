import { randomUUID } from 'node:crypto';
import { FastifyPluginAsync } from 'fastify';
import { Db } from 'mongodb';
import {
  AssetDeletionResponseSchema,
  PhotoAssetListResponseSchema,
  UploadIntentResponseSchema,
} from '@snapprint/contracts';
import {
  authenticateCustomerSession,
  listAccessibleSessionAssets,
  requireCustomerStudioSession,
  resolveAccessibleSessionPhotoAsset,
  resolveSessionPhotoAsset,
  validateUploadIntent,
} from './asset-auth.js';
import { handleCustomerUpload } from './customer-upload.js';
import { measureStorefront, traceStorefront } from './storefront-performance.js';
import { AppConfig, loadConfig } from './config.js';
import { getDb } from './db.js';
import { deleteCustomerSessionAsset } from './document-lifecycle.js';
import { buildAssetStorageKey } from './retained-asset-storage.js';
import { getStorageService, StorageService } from './storage/storage-service.js';

export interface AssetRouteOptions {
  db?: Db;
  config?: AppConfig;
  storage?: StorageService;
}

export const assetRoutes: FastifyPluginAsync<AssetRouteOptions> = async (app, opts) => {
  const config = opts?.config ?? loadConfig();
  const getEffectiveDb = (): Db => opts?.db ?? getDb();
  const getEffectiveStorage = (): StorageService => opts?.storage ?? getStorageService();

  // 1. Upload Intent Handshake
  app.post<{ Params: { slug: string; sessionId: string } }>(
    '/public/studios/:slug/sessions/:sessionId/assets/intent',
    async (request, reply) => {
      const db = getEffectiveDb();
      const auth = await requireCustomerStudioSession(request, reply, db, config.sessionSecret);
      if (!auth) return;
      const { session, studio } = auth;
      const intent = await validateUploadIntent(
        db,
        studio.id,
        session.sessionId,
        request.body,
        reply
      );
      if (!intent) return;
      const assetId = randomUUID();
      const storageKey = buildAssetStorageKey(
        getEffectiveStorage(),
        studio.id,
        session.sessionId,
        assetId,
        intent.filename
      );
      return reply.status(200).send(
        UploadIntentResponseSchema.parse({
          assetId,
          storageKey,
          uploadUrl: `/public/studios/${studio.slug}/sessions/${session.sessionId}/assets/upload?assetId=${assetId}`,
          expiresAt: session.expiresAt,
        })
      );
    }
  );

  // The legacy intent route remains available to existing clients.
  app.post<{ Params: { slug: string; sessionId: string } }>(
    '/public/studios/:slug/sessions/:sessionId/assets/upload',
    (request, reply) =>
      traceStorefront(request, 'asset.upload', () =>
        handleCustomerUpload(
          request,
          reply,
          getEffectiveDb(),
          config.sessionSecret,
          getEffectiveStorage
        )
      )
  );

  // 3. List Assets in Session
  app.get<{ Params: { slug: string; sessionId: string } }>(
    '/public/studios/:slug/sessions/:sessionId/assets',
    async (request, reply) => {
      const session = authenticateCustomerSession(request, reply, config.sessionSecret);
      if (!session) return;
      const now = new Date();
      const assets = await listAccessibleSessionAssets(
        getEffectiveDb(),
        session.studioId,
        session.sessionId,
        now
      );
      return reply.status(200).send(
        PhotoAssetListResponseSchema.parse({
          assets,
          totalCount: assets.length,
          serverTime: now.toISOString(),
        })
      );
    }
  );

  // 4. Controlled Private File / Document Preview
  app.get<{
    Params: { slug: string; sessionId: string; assetId: string };
    Querystring: { token?: string };
  }>('/public/studios/:slug/sessions/:sessionId/assets/:assetId/preview', (request, reply) =>
    traceStorefront(request, 'asset.preview', async () => {
      const db = getEffectiveDb();
      const auth = await measureStorefront('mongo.session_auth', () =>
        requireCustomerStudioSession(request, reply, db, config.sessionSecret)
      );
      if (!auth) return;
      const asset = await measureStorefront('mongo.asset_access', () =>
        resolveAccessibleSessionPhotoAsset(db, auth.session, request.params.assetId, reply)
      );
      if (!asset) return;

      const etag = `"${encodeURIComponent(asset.assetId)}-${Date.parse(asset.createdAt)}"`;
      reply.header('ETag', etag).header('Cache-Control', 'private, no-store');
      if (request.headers['if-none-match'] === etag) return reply.code(304).send();

      const item = await measureStorefront('storage.read', () =>
        getEffectiveStorage().get(asset.storageKey)
      );
      if (!item) {
        return reply.status(404).send({
          statusCode: 404,
          code: 'FILE_NOT_FOUND',
          message: 'Asset binary was not found in private storage.',
        });
      }

      return reply
        .header('Content-Type', item.mimeType)
        .header('X-Content-Type-Options', 'nosniff')
        .send(Buffer.from(item.data));
    })
  );

  // 5. Delete Asset
  app.delete<{ Params: { slug: string; sessionId: string; assetId: string } }>(
    '/public/studios/:slug/sessions/:sessionId/assets/:assetId',
    async (request, reply) => {
      const session = authenticateCustomerSession(request, reply, config.sessionSecret);
      if (!session) return;
      const asset = await resolveSessionPhotoAsset(
        getEffectiveDb(),
        session,
        request.params.assetId,
        reply
      );
      if (!asset) return;

      const delRes = await deleteCustomerSessionAsset({
        db: getEffectiveDb(),
        storage: getEffectiveStorage(),
        studioId: session.studioId,
        sessionId: session.sessionId,
        asset,
      });
      if (!delRes.ok) {
        return reply
          .status(delRes.statusCode)
          .send({ statusCode: delRes.statusCode, code: delRes.code, message: delRes.message });
      }

      return reply
        .status(200)
        .send(AssetDeletionResponseSchema.parse({ success: true, assetId: asset.assetId }));
    }
  );
};
