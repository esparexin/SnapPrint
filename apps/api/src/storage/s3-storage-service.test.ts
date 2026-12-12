import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { describe, expect, it, vi } from 'vitest';
import { buildAssetStorageKey } from '../retained-asset-storage.js';
import { routeS3Storage } from './s3-storage-routing.js';
import { S3StorageService } from './s3-storage-service.js';
import { deleteStorageObject, MemoryStorageService } from './storage-service.js';

describe('S3 asset storage', () => {
  it.each([
    ['document.pdf', 'application/pdf'],
    ['image.png', 'image/png'],
  ])(
    'writes, reads and deletes %s through S3 with its original content type',
    async (filename, mimeType) => {
      const client = new S3Client({ region: 'ap-south-1' });
      const send = vi.spyOn(client, 'send');
      const data = Uint8Array.of(1, 2, 3);
      send
        .mockImplementationOnce(async () => ({}))
        .mockImplementationOnce(async () => ({
          Body: { transformToByteArray: async () => data },
          ContentType: mimeType,
        }))
        .mockImplementationOnce(async () => ({}));
      const storage = routeS3Storage(
        new S3StorageService('private-files', client),
        new MemoryStorageService(true)
      );
      const key = buildAssetStorageKey(storage, 'studio', 'session', 'asset', filename);
      const object = {
        Bucket: 'private-files',
        Key: `studios/studio/sessions/session/asset/${filename}`,
      };
      expect(key).toBe(`s3/${object.Key}`);

      await storage.put(key, data, mimeType);
      expect(await storage.get(key)).toEqual({ data, mimeType });
      expect(await deleteStorageObject(storage, key)).toEqual({ outcome: 'deleted' });
      expect(send.mock.calls.map(([command]) => command)).toEqual([
        expect.any(PutObjectCommand),
        expect.any(GetObjectCommand),
        expect.any(DeleteObjectCommand),
      ]);
      expect(send.mock.calls.map(([command]) => command.input)).toEqual([
        { ...object, Body: data, ContentType: mimeType },
        object,
        object,
      ]);
    }
  );

  it('reads and cleans up an existing asset through its original provider', async () => {
    const legacy = new MemoryStorageService(true);
    const s3 = new MemoryStorageService(true);
    const storage = routeS3Storage(s3, legacy);
    const key = 'studios/studio/sessions/session/asset/document.pdf';
    const mimeType = 'application/pdf';
    const original = Uint8Array.of(1);
    const replacement = Uint8Array.of(2);
    await legacy.put(key, original, mimeType);
    await s3.put(key, replacement, mimeType);

    expect(await storage.get(key)).toEqual({ data: original, mimeType });
    expect(await deleteStorageObject(storage, key)).toEqual({ outcome: 'deleted' });
    expect(await storage.get(key)).toBeNull();
    expect(await s3.get(key)).toEqual({ data: replacement, mimeType });
  });
});
