import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import type { StorageDeleteResult, StorageService } from './storage-service.js';

const TRANSFER_TIMEOUT_MS = 120_000;

export class S3StorageService implements StorageService {
  constructor(
    private readonly bucket: string,
    private readonly client: S3Client
  ) {}

  async put(key: string, data: Uint8Array, mimeType: string): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: data,
        ContentType: mimeType,
      }),
      { abortSignal: AbortSignal.timeout(TRANSFER_TIMEOUT_MS) }
    );
  }

  async get(key: string): Promise<{ data: Uint8Array; mimeType: string } | null> {
    try {
      const result = await this.client.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: key }),
        { abortSignal: AbortSignal.timeout(TRANSFER_TIMEOUT_MS) }
      );
      if (!result.Body) throw new Error('S3 returned an empty response body');
      return {
        data: await result.Body.transformToByteArray(),
        mimeType: result.ContentType ?? 'application/octet-stream',
      };
    } catch (error) {
      if (error instanceof S3ServiceException && error.name === 'NoSuchKey') return null;
      throw error;
    }
  }

  async delete(key: string): Promise<boolean> {
    return (await this.deleteWithResult(key)).outcome === 'deleted';
  }

  async deleteWithResult(key: string): Promise<StorageDeleteResult> {
    try {
      await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }), {
        abortSignal: AbortSignal.timeout(TRANSFER_TIMEOUT_MS),
      });
      // DeleteObject also succeeds when the key is already absent.
      return { outcome: 'deleted' };
    } catch (error) {
      const status =
        error instanceof S3ServiceException ? error.$metadata.httpStatusCode : undefined;
      const permanent = status !== undefined && status < 500 && status !== 408 && status !== 429;
      return {
        outcome: permanent ? 'permanent_failure' : 'transient_failure',
        errorMessage: status
          ? `S3 delete failed with status ${status}`
          : 'S3 delete request failed',
      };
    }
  }
}
