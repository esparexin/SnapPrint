import { createHash } from 'node:crypto';
import { measureProviderRequest } from '../storefront-performance.js';
import { readCloudinaryDownload } from './cloudinary-download.js';
import { StorageDeleteResult, StorageService } from './storage-service.js';

const CLOUDINARY_TRANSFER_TIMEOUT_MS = 120_000;

export interface CloudinaryStorageConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  folder?: string;
}

export function generateCloudinarySignature(
  params: Record<string, string | number>,
  apiSecret: string
): string {
  const sortedKeys = Object.keys(params).sort();
  const serialized = sortedKeys.map((key) => `${key}=${params[key]}`).join('&');
  return createHash('sha1').update(`${serialized}${apiSecret}`).digest('hex');
}

export class CloudinaryStorageService implements StorageService {
  private readonly cloudName: string;
  private readonly apiKey: string;
  private readonly apiSecret: string;
  private readonly folder?: string;
  private readonly fetchFn: typeof fetch;
  private readonly urlCache = new Map<string, { secureUrl: string; mimeType: string }>();

  constructor(config: CloudinaryStorageConfig, fetchFn: typeof fetch = fetch) {
    if (!config.cloudName || !config.apiKey || !config.apiSecret) {
      throw new Error('Cloudinary credentials (cloudName, apiKey, apiSecret) are required.');
    }
    this.cloudName = config.cloudName;
    this.apiKey = config.apiKey;
    this.apiSecret = config.apiSecret;
    this.folder = config.folder;
    this.fetchFn = fetchFn;
  }

  private resolveResourceType(mimeType: string): 'image' | 'raw' {
    if (mimeType.startsWith('image/')) return 'image';
    return 'raw';
  }

  private buildFullPublicId(storageKey: string): string {
    const cleanKey = storageKey.replace(/\.\./g, '');
    return this.folder ? `${this.folder}/${cleanKey}` : cleanKey;
  }

  async put(storageKey: string, data: Uint8Array, mimeType: string): Promise<void> {
    const resourceType = this.resolveResourceType(mimeType);
    const fullPublicId = this.buildFullPublicId(storageKey);
    const timestamp = Math.floor(Date.now() / 1000);

    const signParams: Record<string, string | number> = {
      overwrite: 'true',
      public_id: fullPublicId,
      timestamp,
    };

    const signature = generateCloudinarySignature(signParams, this.apiSecret);

    const formData = new FormData();
    const blob = new Blob([data], { type: mimeType });
    formData.append('file', blob, storageKey.split('/').pop() || 'asset');
    formData.append('api_key', this.apiKey);
    formData.append('timestamp', String(timestamp));
    formData.append('public_id', fullPublicId);
    formData.append('overwrite', 'true');
    formData.append('signature', signature);

    const uploadUrl = `https://api.cloudinary.com/v1_1/${this.cloudName}/${resourceType}/upload`;
    const response = await this.request('upload', uploadUrl, {
      method: 'POST',
      body: formData,
      signal: AbortSignal.timeout(CLOUDINARY_TRANSFER_TIMEOUT_MS),
    });

    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      throw new Error(`Cloudinary upload failed with status ${response.status}`);
    }

    const payload = (await response.json().catch(() => ({}))) as { secure_url?: string };
    if (payload?.secure_url) {
      this.urlCache.set(storageKey, { secureUrl: payload.secure_url, mimeType });
    }
  }

  private request(operation: string, url: string, init: RequestInit) {
    return measureProviderRequest(`cloudinary.${operation}`, () => this.fetchFn(url, init));
  }

  private inferMimeFromKey(storageKey: string): string {
    const lower = storageKey.toLowerCase();
    if (lower.endsWith('.pdf')) return 'application/pdf';
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.webp')) return 'image/webp';
    return 'image/jpeg';
  }

  private buildSignedDownloadUrl(resourceType: 'image' | 'raw', publicId: string): string {
    const timestamp = Math.floor(Date.now() / 1000);
    const params: Record<string, string | number> = {
      public_id: publicId,
      timestamp,
      type: 'upload',
    };
    const signature = generateCloudinarySignature(params, this.apiSecret);
    const qs = new URLSearchParams({
      api_key: this.apiKey,
      public_id: publicId,
      timestamp: String(timestamp),
      type: 'upload',
      signature,
    });
    return `https://api.cloudinary.com/v1_1/${this.cloudName}/${resourceType}/download?${qs.toString()}`;
  }

  private async trySignedDownload(
    storageKey: string,
    fullPublicId: string,
    isPdf: boolean,
    signal: AbortSignal
  ): Promise<{ data: Uint8Array; mimeType: string } | null> {
    const resourceTypes: Array<'image' | 'raw'> = isPdf ? ['raw', 'image'] : ['image', 'raw'];
    const strippedId = fullPublicId.replace(/\.[^/.]+$/, '');
    const idTargets = strippedId !== fullPublicId ? [fullPublicId, strippedId] : [fullPublicId];
    const fallbackMime = this.inferMimeFromKey(storageKey);

    for (const resourceType of resourceTypes) {
      for (const targetId of idTargets) {
        if (signal.aborted) return null;
        const signedUrl = this.buildSignedDownloadUrl(resourceType, targetId);
        try {
          const asset = await readCloudinaryDownload(
            () => this.request('signed_download', signedUrl, { signal }),
            fallbackMime
          );
          if (asset) return asset;
        } catch {
          continue;
        }
      }
    }
    return null;
  }

  async get(storageKey: string): Promise<{ data: Uint8Array; mimeType: string } | null> {
    const signal = AbortSignal.timeout(CLOUDINARY_TRANSFER_TIMEOUT_MS);
    const cached = this.urlCache.get(storageKey);
    if (cached) {
      try {
        const asset = await readCloudinaryDownload(
          () => this.request('cached_download', cached.secureUrl, { signal }),
          cached.mimeType
        );
        if (asset) return { ...asset, mimeType: cached.mimeType };
      } catch {
        // Fall back to the legacy delivery and signed URLs.
      }
      this.urlCache.delete(storageKey);
    }

    const fullPublicId = this.buildFullPublicId(storageKey);
    const isPdf = storageKey.toLowerCase().endsWith('.pdf');
    const resourceTypes = isPdf ? ['raw', 'image'] : ['image', 'raw'];
    for (const resourceType of resourceTypes) {
      if (signal.aborted) return null;
      const url = `https://res.cloudinary.com/${this.cloudName}/${resourceType}/upload/${fullPublicId}`;
      if (url === cached?.secureUrl) continue;
      try {
        const mimeType =
          resourceType === 'raw' ? 'application/pdf' : this.inferMimeFromKey(storageKey);
        const asset = await readCloudinaryDownload(
          () => this.request('download', url, { signal }),
          mimeType
        );
        if (asset) {
          this.urlCache.set(storageKey, { secureUrl: url, mimeType: asset.mimeType });
          return asset;
        }
      } catch {
        continue;
      }
    }

    return this.trySignedDownload(storageKey, fullPublicId, isPdf, signal);
  }

  async delete(storageKey: string): Promise<boolean> {
    const res = await this.deleteWithResult(storageKey);
    return res.outcome === 'deleted';
  }

  async deleteWithResult(storageKey: string): Promise<StorageDeleteResult> {
    const fullPublicId = this.buildFullPublicId(storageKey);
    const timestamp = Math.floor(Date.now() / 1000);
    const resourceTypes: Array<'image' | 'raw'> = ['image', 'raw'];
    const strippedId = fullPublicId.replace(/\.[^/.]+$/, '');
    const idTargets = strippedId !== fullPublicId ? [strippedId, fullPublicId] : [fullPublicId];
    const signal = AbortSignal.timeout(CLOUDINARY_TRANSFER_TIMEOUT_MS);
    let transientError: string | undefined;
    let permanentError: string | undefined;

    for (const resourceType of resourceTypes) {
      for (const targetId of idTargets) {
        const signature = generateCloudinarySignature(
          { public_id: targetId, timestamp },
          this.apiSecret
        );
        const formData = new FormData();
        formData.append('public_id', targetId);
        formData.append('timestamp', String(timestamp));
        formData.append('api_key', this.apiKey);
        formData.append('signature', signature);
        const destroyUrl = `https://api.cloudinary.com/v1_1/${this.cloudName}/${resourceType}/destroy`;
        try {
          const res = await this.request('delete', destroyUrl, {
            method: 'POST',
            body: formData,
            signal,
          });
          if (res.ok) {
            const result = (await res.json().catch(() => ({}))) as { result?: string };
            if (result.result === 'ok') {
              this.urlCache.delete(storageKey);
              return { outcome: 'deleted' };
            }
          } else if (res.status === 400 || res.status === 401 || res.status === 403) {
            permanentError = `Cloudinary delete rejected with status ${res.status}`;
          } else {
            transientError = `Cloudinary delete failed with status ${res.status}`;
          }
        } catch (err) {
          transientError = err instanceof Error ? err.message : 'Cloudinary delete network failure';
        }
      }
    }

    this.urlCache.delete(storageKey);
    if (transientError) return { outcome: 'transient_failure', errorMessage: transientError };
    if (permanentError) return { outcome: 'permanent_failure', errorMessage: permanentError };
    return { outcome: 'not_found' };
  }
}
