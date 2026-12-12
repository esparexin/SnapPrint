import { promises as fs } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { S3Client } from '@aws-sdk/client-s3';
import { CloudinaryStorageService } from './cloudinary-storage-service.js';
import { routeS3Storage } from './s3-storage-routing.js';
import { S3StorageService } from './s3-storage-service.js';

export type StorageDeleteOutcome =
  | 'deleted'
  | 'not_found'
  | 'transient_failure'
  | 'permanent_failure';

export interface StorageDeleteResult {
  outcome: StorageDeleteOutcome;
  errorMessage?: string;
}

export interface StorageService {
  prepareKey?(storageKey: string): string;
  put(storageKey: string, data: Uint8Array, mimeType: string): Promise<void>;
  get(storageKey: string): Promise<{ data: Uint8Array; mimeType: string } | null>;
  delete(storageKey: string): Promise<boolean>;
  deleteWithResult?(storageKey: string): Promise<StorageDeleteResult>;
}

export async function deleteStorageObject(
  storage: StorageService,
  storageKey: string
): Promise<StorageDeleteResult> {
  if (typeof storage.deleteWithResult === 'function') {
    return storage.deleteWithResult(storageKey);
  }
  try {
    const deleted = await storage.delete(storageKey);
    return deleted ? { outcome: 'deleted' } : { outcome: 'not_found' };
  } catch (err) {
    return {
      outcome: 'transient_failure',
      errorMessage: err instanceof Error ? err.message : 'Storage delete failed',
    };
  }
}

export class MemoryStorageService implements StorageService {
  private store = new Map<string, { data: Uint8Array; mimeType: string }>();

  constructor(private readonly allowInProduction = false) {
    if (!this.allowInProduction && process.env.NODE_ENV === 'production') {
      throw new Error(
        'MemoryStorageService is not permitted in production. Use LocalDiskStorageService or a persistent storage provider.'
      );
    }
  }

  async put(storageKey: string, data: Uint8Array, mimeType: string): Promise<void> {
    this.store.set(storageKey, { data: new Uint8Array(data), mimeType });
  }

  async get(storageKey: string): Promise<{ data: Uint8Array; mimeType: string } | null> {
    const item = this.store.get(storageKey);
    return item ? { data: new Uint8Array(item.data), mimeType: item.mimeType } : null;
  }

  async delete(storageKey: string): Promise<boolean> {
    return this.store.delete(storageKey);
  }

  async deleteWithResult(storageKey: string): Promise<StorageDeleteResult> {
    return this.store.delete(storageKey) ? { outcome: 'deleted' } : { outcome: 'not_found' };
  }
}

export class LocalDiskStorageService implements StorageService {
  constructor(private baseDir: string = resolve(process.cwd(), '.storage/private')) {}

  private resolvePath(storageKey: string): string {
    const safeKey = storageKey.replace(/\.\./g, '');
    return resolve(this.baseDir, safeKey);
  }

  async put(storageKey: string, data: Uint8Array, mimeType: string): Promise<void> {
    const filePath = this.resolvePath(storageKey);
    await fs.mkdir(dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, data);
    await fs.writeFile(`${filePath}.meta`, JSON.stringify({ mimeType }));
  }

  async get(storageKey: string): Promise<{ data: Uint8Array; mimeType: string } | null> {
    const filePath = this.resolvePath(storageKey);
    try {
      const data = await fs.readFile(filePath);
      const metaRaw = await fs.readFile(`${filePath}.meta`, 'utf-8').catch(() => '{}');
      const meta = JSON.parse(metaRaw);
      return { data: new Uint8Array(data), mimeType: meta.mimeType || 'application/octet-stream' };
    } catch {
      return null;
    }
  }

  async delete(storageKey: string): Promise<boolean> {
    const res = await this.deleteWithResult(storageKey);
    return res.outcome === 'deleted';
  }

  async deleteWithResult(storageKey: string): Promise<StorageDeleteResult> {
    const filePath = this.resolvePath(storageKey);
    try {
      await fs.unlink(filePath);
      await fs.unlink(`${filePath}.meta`).catch(() => {});
      return { outcome: 'deleted' };
    } catch (err) {
      const code = (err as NodeJS.ErrnoException | null)?.code;
      if (code === 'ENOENT') {
        await fs.unlink(`${filePath}.meta`).catch(() => {});
        return { outcome: 'not_found' };
      }
      if (code === 'EACCES' || code === 'EPERM' || code === 'EISDIR' || code === 'ENOTDIR') {
        return {
          outcome: 'permanent_failure',
          errorMessage: err instanceof Error ? err.message : `Local storage error (${code})`,
        };
      }
      return {
        outcome: 'transient_failure',
        errorMessage: err instanceof Error ? err.message : 'Local storage delete failed',
      };
    }
  }
}

let defaultStorageService: StorageService = new MemoryStorageService(true);

export function getStorageService(): StorageService {
  return defaultStorageService;
}

export function setStorageService(service: StorageService): void {
  defaultStorageService = service;
}

export interface StorageConfig {
  nodeEnv?: string;
  storageBaseDir?: string;
  s3BucketName?: string;
  awsRegion?: string;
  cloudinaryCloudName?: string;
  cloudinaryApiKey?: string;
  cloudinaryApiSecret?: string;
  cloudinaryUrl?: string;
  cloudinaryFolder?: string;
}

export function createStorageService(
  config: StorageConfig = {},
  customFetch: typeof fetch = fetch
): StorageService {
  const legacy = createLegacyStorageService(config, customFetch);
  if (!config.s3BucketName) return legacy;
  if (!config.awsRegion) throw new Error('AWS_REGION is required when S3_BUCKET_NAME is set');
  const s3 = new S3StorageService(config.s3BucketName, new S3Client({ region: config.awsRegion }));
  return routeS3Storage(s3, legacy);
}

function createLegacyStorageService(
  config: StorageConfig,
  customFetch: typeof fetch
): StorageService {
  let cloudName = config.cloudinaryCloudName;
  let apiKey = config.cloudinaryApiKey;
  let apiSecret = config.cloudinaryApiSecret;

  if ((!cloudName || !apiKey || !apiSecret) && config.cloudinaryUrl) {
    try {
      const parsed = new URL(config.cloudinaryUrl);
      if (parsed.protocol === 'cloudinary:') {
        apiKey = apiKey || (parsed.username ? decodeURIComponent(parsed.username) : undefined);
        apiSecret =
          apiSecret || (parsed.password ? decodeURIComponent(parsed.password) : undefined);
        cloudName = cloudName || parsed.hostname || parsed.host || undefined;
      }
    } catch {
      const match = config.cloudinaryUrl.match(/^cloudinary:\/\/([^:]+):([^@]+)@([^/?#]+)/);
      if (match) {
        apiKey = apiKey || decodeURIComponent(match[1]);
        apiSecret = apiSecret || decodeURIComponent(match[2]);
        cloudName = cloudName || match[3];
      }
    }
  }

  if (cloudName && apiKey && apiSecret) {
    return new CloudinaryStorageService(
      {
        cloudName,
        apiKey,
        apiSecret,
        folder: config.cloudinaryFolder,
      },
      customFetch
    );
  }
  if (config.nodeEnv === 'production') {
    return new LocalDiskStorageService(config.storageBaseDir);
  }
  return new MemoryStorageService(true);
}

export function initializeStorageService(
  config: StorageConfig = {},
  customFetch: typeof fetch = fetch
): StorageService {
  const service = createStorageService(config, customFetch);
  setStorageService(service);
  return service;
}
