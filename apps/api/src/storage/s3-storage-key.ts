const S3_PREFIX = 's3/';

export function markS3StorageKey(key: string): string {
  return S3_PREFIX + key;
}

export function isS3StorageKey(key: string): boolean {
  return key.startsWith(S3_PREFIX);
}

export function withoutStoragePrefix(key: string): string {
  return isS3StorageKey(key) ? key.slice(S3_PREFIX.length) : key;
}
