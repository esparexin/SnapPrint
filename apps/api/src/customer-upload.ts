import { createHash, randomUUID } from 'node:crypto';
import { setTimeout } from 'node:timers/promises';
import type { FastifyRequest, FastifyReply } from 'fastify';
import type { Db } from 'mongodb';
import { PhotoAssetSchema, UploadAssetQuerySchema, UploadLimits } from '@snapprint/contracts';
import { requireCustomerStudioSession } from './asset-auth.js';
import { inspectUploadedFileWithPhysicalMeta } from './asset-inspector.js';
import {
  completeCustomerUpload,
  claimFailedUploadCleanup,
  reserveCustomerUpload,
} from './repositories/customer-upload.repository.js';
import {
  acquireWorkerLease,
  releaseWorkerLease,
} from './repositories/photo-asset-retention.repository.js';
import {
  buildAssetStorageKey,
  discardRetainedAsset,
  writeRetainedAsset,
} from './retained-asset-storage.js';
import { measureStorefront } from './storefront-performance.js';
import type { StorageService } from './storage/storage-service.js';

type UploadRequest = FastifyRequest<{ Params: { slug: string; sessionId: string } }>;

export async function handleCustomerUpload(
  request: UploadRequest,
  reply: FastifyReply,
  db: Db,
  sessionSecret: string,
  getStorage: () => StorageService
) {
  const fail = (status: number, code: string, message: string) =>
    reply.code(status).send({ statusCode: status, code, message });
  const auth = await measureStorefront('mongo.session_auth', () =>
    requireCustomerStudioSession(request, reply, db, sessionSecret)
  );
  if (!auth) return;
  const query = UploadAssetQuerySchema.safeParse(request.query ?? {});
  if (!query.success) return fail(400, 'INVALID_UPLOAD_ID', 'Invalid upload identifier.');

  const file = await request.file({ limits: { fileSize: UploadLimits.maxFileSize } });
  if (!file) return fail(400, 'MISSING_FILE', 'No file was provided in the multipart upload.');
  const buffer = await measureStorefront('upload.receive', () => file.toBuffer());
  if (file.file.truncated) {
    return fail(400, 'FILE_TOO_LARGE', 'File exceeds the maximum upload size.');
  }

  const inspection = await measureStorefront('document.inspect', () =>
    inspectUploadedFileWithPhysicalMeta(buffer, file.mimetype)
  );
  if (!inspection.ok) return fail(inspection.statusCode, inspection.code, inspection.message);
  const { studio, session } = auth;
  const assetId = query.data.assetId ?? randomUUID();
  const storage = getStorage();
  const parsed = PhotoAssetSchema.safeParse({
    ...inspection,
    assetId,
    studioId: studio.id,
    sessionId: session.sessionId,
    originalFilename: file.filename,
    fileSizeBytes: buffer.length,
    storageKey: buildAssetStorageKey(storage, studio.id, session.sessionId, assetId, file.filename),
    createdAt: new Date().toISOString(),
  });
  if (!parsed.success) return fail(400, 'INVALID_UPLOAD', 'Invalid upload metadata.');

  const proposedAsset = parsed.data;
  const hash = await measureStorefront('document.fingerprint', () =>
    createHash('sha256').update(buffer).digest('hex')
  );
  const owner = randomUUID();
  const leaseId = `customer_upload:${studio.id}:${session.sessionId}`;
  const deadline = Date.now() + 3000;
  const acquired = await measureStorefront('mongo.upload_lock', async () => {
    do {
      if (await acquireWorkerLease(db, leaseId, owner, 30_000)) return true;
      await setTimeout(20 + Math.floor(Math.random() * 30));
    } while (Date.now() < deadline && !request.raw.aborted);
    return false;
  });
  if (!acquired) return fail(409, 'UPLOAD_IN_PROGRESS', 'Please retry this file shortly.');

  const reservation = await measureStorefront('mongo.upload_reserve', async () => {
    try {
      return await reserveCustomerUpload(db, proposedAsset, hash, owner);
    } finally {
      await releaseWorkerLease(db, leaseId, owner).catch((err: unknown) => {
        request.log.warn(
          { errName: err instanceof Error ? err.name : undefined },
          'Upload admission lease release failed'
        );
      });
    }
  });
  if (reservation.kind === 'error') {
    return fail(reservation.status, reservation.code, reservation.message);
  }
  if (reservation.kind === 'stored') return reply.code(201).send(reservation.asset);

  const asset = { ...proposedAsset, storageKey: reservation.storageKey };
  try {
    await writeRetainedAsset(storage, asset, buffer);
    const saved = await measureStorefront('mongo.upload_complete', () =>
      completeCustomerUpload(db, asset, owner)
    );
    if (!saved) return fail(409, 'UPLOAD_IN_PROGRESS', 'Please retry this file shortly.');
    return reply.code(201).send(saved);
  } catch (error) {
    // If the MongoDB acknowledgement was lost, leave any completed asset intact.
    try {
      if (await claimFailedUploadCleanup(db, asset, owner)) {
        await discardRetainedAsset(db, storage, asset, request.log);
      }
    } catch (err) {
      request.log.warn(
        { errName: err instanceof Error ? err.name : undefined },
        'Upload status could not be reconciled'
      );
    }
    throw error;
  }
}
