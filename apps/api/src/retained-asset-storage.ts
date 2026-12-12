import type { PhotoAsset } from '@snapprint/contracts';
import { buildPrivateStorageKey } from '@snapprint/domain';
import type { FastifyBaseLogger } from 'fastify';
import type { Db } from 'mongodb';
import { deletePhotoAssetRecord } from './repositories/photo-asset.repository.js';
import { deleteStorageObject, type StorageService } from './storage/storage-service.js';
import { measureStorefront } from './storefront-performance.js';

export function buildAssetStorageKey(
  storage: StorageService,
  studioId: string,
  sessionId: string,
  assetId: string,
  filename: string
): string {
  const key = buildPrivateStorageKey(studioId, sessionId, assetId, filename);
  return storage.prepareKey?.(key) ?? key;
}

export function writeRetainedAsset(storage: StorageService, asset: PhotoAsset, bytes: Uint8Array) {
  return measureStorefront('storage.write', () =>
    storage.put(asset.storageKey, bytes, asset.mimeType)
  );
}

export async function discardRetainedAsset(
  db: Db,
  storage: StorageService,
  asset: PhotoAsset,
  log: FastifyBaseLogger
): Promise<void> {
  try {
    const result = await deleteStorageObject(storage, asset.storageKey);
    if (result.outcome === 'deleted' || result.outcome === 'not_found') {
      await deletePhotoAssetRecord(db, asset.studioId, asset.sessionId, asset.assetId);
      return;
    }
    log.warn(
      { assetId: asset.assetId, outcome: result.outcome },
      'Asset cleanup left for retention worker'
    );
  } catch (err) {
    log.warn(
      { errName: err instanceof Error ? err.name : undefined, assetId: asset.assetId },
      'Asset cleanup left for retention worker'
    );
  }
}
