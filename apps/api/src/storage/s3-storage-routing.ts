import { isS3StorageKey, markS3StorageKey, withoutStoragePrefix } from './s3-storage-key.js';
import { deleteStorageObject, type StorageService } from './storage-service.js';

export function routeS3Storage(s3: StorageService, legacy: StorageService): StorageService {
  const provider = (key: string) => (isS3StorageKey(key) ? s3 : legacy);
  return {
    prepareKey: markS3StorageKey,
    put: (key, data, mimeType) => provider(key).put(withoutStoragePrefix(key), data, mimeType),
    get: (key) => provider(key).get(withoutStoragePrefix(key)),
    delete: (key) => provider(key).delete(withoutStoragePrefix(key)),
    deleteWithResult: (key) => deleteStorageObject(provider(key), withoutStoragePrefix(key)),
  };
}
