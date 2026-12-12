import { FastifyReply, FastifyRequest } from 'fastify';
import { Db } from 'mongodb';
import {
  PhotoAsset,
  Studio,
  UploadIntentRequest,
  UploadIntentRequestSchema,
} from '@snapprint/contracts';
import {
  DOCUMENT_EXPIRED_PRINT_MESSAGE,
  isDocumentAccessible,
  validateUploadRequest,
} from '@snapprint/domain';
import {
  countPhotoAssetsBySession,
  findPhotoAssetById,
  listDraftPhotoAssetsBySession,
} from './repositories/photo-asset.repository.js';
import { findStudioBySlug } from './repositories/studio.repository.js';
import { SessionTokenPayload, verifySessionToken } from './session-token.js';

export function authenticateCustomerSession(
  request: FastifyRequest<{
    Params: { slug: string; sessionId: string };
    Querystring?: { token?: string; [key: string]: unknown };
  }>,
  reply: FastifyReply,
  sessionSecret: string
): SessionTokenPayload | null {
  const authHeader = request.headers.authorization;
  let token: string | undefined;

  if (authHeader?.startsWith('Bearer ')) {
    token = authHeader.substring(7).trim();
  } else if (typeof request.headers['x-session-token'] === 'string') {
    token = request.headers['x-session-token'].trim();
  } else if (request.query && typeof (request.query as { token?: unknown }).token === 'string') {
    token = ((request.query as { token?: string }).token || '').trim();
  }

  if (!token) {
    reply.status(401).send({
      statusCode: 401,
      code: 'MISSING_SESSION_TOKEN',
      message: 'Customer session token required via Authorization: Bearer <token>.',
    });
    return null;
  }

  try {
    const payload = verifySessionToken(token, sessionSecret);
    if (payload.sessionId !== request.params.sessionId) {
      reply.status(403).send({
        statusCode: 403,
        code: 'SESSION_MISMATCH',
        message: 'Session token does not match the requested route session.',
      });
      return null;
    }
    return payload;
  } catch (err) {
    reply.status(401).send({
      statusCode: 401,
      code: 'INVALID_SESSION_TOKEN',
      message: err instanceof Error ? err.message : 'Invalid session token.',
    });
    return null;
  }
}

export async function verifyStudioSessionOwnership(
  db: Db,
  slug: string,
  sessionStudioId: string,
  reply: FastifyReply
): Promise<Studio | null> {
  const studio = await findStudioBySlug(db, slug);
  if (!studio || studio.id !== sessionStudioId) {
    reply.status(403).send({
      statusCode: 403,
      code: 'TENANT_MISMATCH',
      message: 'Session is not authorized for this studio.',
    });
    return null;
  }
  return studio;
}

export async function requireCustomerStudioSession(
  request: FastifyRequest<{
    Params: { slug: string; sessionId: string };
    Querystring?: { token?: string; [key: string]: unknown };
  }>,
  reply: FastifyReply,
  db: Db,
  sessionSecret: string
): Promise<{ session: SessionTokenPayload; studio: Studio } | null> {
  const session = authenticateCustomerSession(request, reply, sessionSecret);
  if (!session) return null;
  const studio = await verifyStudioSessionOwnership(
    db,
    request.params.slug,
    session.studioId,
    reply
  );
  if (!studio) return null;
  return { session, studio };
}

export async function validateUploadIntent(
  db: Db,
  studioId: string,
  sessionId: string,
  body: unknown,
  reply: FastifyReply
): Promise<UploadIntentRequest | null> {
  const count = await countPhotoAssetsBySession(db, studioId, sessionId);
  const bodyResult = UploadIntentRequestSchema.safeParse(body);
  if (!bodyResult.success) {
    reply.status(400).send({
      statusCode: 400,
      code: 'INVALID_UPLOAD_INTENT',
      message: 'Invalid upload intent parameters.',
    });
    return null;
  }

  const policy = validateUploadRequest({
    mimeType: bodyResult.data.mimeType,
    fileSizeBytes: bodyResult.data.fileSizeBytes,
    currentSessionFilesCount: count,
  });

  if (!policy.ok) {
    reply.status(400).send({
      statusCode: 400,
      code: 'UPLOAD_POLICY_VIOLATION',
      message: policy.error,
    });
    return null;
  }

  return bodyResult.data;
}

export async function resolveSessionPhotoAsset(
  db: Db,
  session: SessionTokenPayload,
  assetId: string,
  reply: FastifyReply
): Promise<PhotoAsset | null> {
  const asset = await findPhotoAssetById(db, session.studioId, session.sessionId, assetId, true);
  if (!asset) {
    reply.status(404).send({
      statusCode: 404,
      code: 'ASSET_NOT_FOUND',
      message: 'Document asset was not found in this session.',
    });
    return null;
  }
  return asset;
}

export async function resolveAccessibleSessionPhotoAsset(
  db: Db,
  session: SessionTokenPayload,
  assetId: string,
  reply: FastifyReply
): Promise<PhotoAsset | null> {
  const asset = await resolveSessionPhotoAsset(db, session, assetId, reply);
  if (!asset) return null;
  if (!isDocumentAccessible(asset, new Date())) {
    reply
      .status(410)
      .header('Cache-Control', 'private, no-store')
      .send({ statusCode: 410, code: 'DOCUMENT_EXPIRED', message: DOCUMENT_EXPIRED_PRINT_MESSAGE });
    return null;
  }
  return asset;
}

export async function listAccessibleSessionAssets(
  db: Db,
  studioId: string,
  sessionId: string,
  now: Date = new Date()
): Promise<PhotoAsset[]> {
  const assets = await listDraftPhotoAssetsBySession(db, studioId, sessionId);
  return assets.filter((asset) => isDocumentAccessible(asset, now));
}
