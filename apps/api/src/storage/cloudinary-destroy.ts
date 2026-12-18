import type { StorageDeleteResult } from './storage-service.js';

export type CloudinaryDestroySignFn = (params: Record<string, string | number>) => string;
export type CloudinaryRequestFn = (
  operation: string,
  url: string,
  init: RequestInit
) => Promise<Response>;

type TargetResult = { outcome: 'deleted' | 'miss' | 'transient' | 'permanent'; error?: string };

async function destroyTarget(
  cloudName: string,
  apiKey: string,
  sign: CloudinaryDestroySignFn,
  request: CloudinaryRequestFn,
  resourceType: 'image' | 'raw',
  targetId: string,
  timestamp: number,
  signal: AbortSignal
): Promise<TargetResult> {
  const signature = sign({ public_id: targetId, timestamp });
  const formData = new FormData();
  formData.append('public_id', targetId);
  formData.append('timestamp', String(timestamp));
  formData.append('api_key', apiKey);
  formData.append('signature', signature);
  const destroyUrl = `https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/destroy`;
  try {
    const res = await request('delete', destroyUrl, { method: 'POST', body: formData, signal });
    if (res.ok) {
      const result = (await res.json().catch(() => ({}))) as { result?: string };
      return result.result === 'ok' ? { outcome: 'deleted' } : { outcome: 'miss' };
    }
    if (res.status === 400 || res.status === 401 || res.status === 403) {
      return {
        outcome: 'permanent',
        error: `Cloudinary delete rejected with status ${res.status}`,
      };
    }
    return { outcome: 'transient', error: `Cloudinary delete failed with status ${res.status}` };
  } catch (err) {
    return {
      outcome: 'transient',
      error: err instanceof Error ? err.message : 'Cloudinary delete network failure',
    };
  }
}

export async function destroyCloudinaryAsset(params: {
  cloudName: string;
  apiKey: string;
  fullPublicId: string;
  storageKey: string;
  timeoutMs: number;
  sign: CloudinaryDestroySignFn;
  request: CloudinaryRequestFn;
}): Promise<StorageDeleteResult> {
  const { cloudName, apiKey, fullPublicId, storageKey, timeoutMs, sign, request } = params;
  const timestamp = Math.floor(Date.now() / 1000);
  const isPdf = storageKey.toLowerCase().endsWith('.pdf');
  const strippedId = fullPublicId.replace(/\.[^/.]+$/, '');
  const candidates: Array<['image' | 'raw', string]> = isPdf
    ? [
        ['raw', fullPublicId],
        ...(strippedId !== fullPublicId ? ([['raw', strippedId]] as Array<['raw', string]>) : []),
        ['image', fullPublicId],
      ]
    : [
        ...(strippedId !== fullPublicId
          ? ([['image', strippedId]] as Array<['image', string]>)
          : []),
        ['image', fullPublicId],
        ['raw', fullPublicId],
      ];
  const signal = AbortSignal.timeout(timeoutMs);
  const [primary, ...fallbacks] = candidates;
  const primaryRes = await destroyTarget(
    cloudName,
    apiKey,
    sign,
    request,
    primary[0],
    primary[1],
    timestamp,
    signal
  );
  if (primaryRes.outcome === 'deleted') return { outcome: 'deleted' };

  const rest = await Promise.all(
    fallbacks.map(([t, id]) =>
      destroyTarget(cloudName, apiKey, sign, request, t, id, timestamp, signal)
    )
  );
  const all = [primaryRes, ...rest];
  if (all.some((r) => r.outcome === 'deleted')) return { outcome: 'deleted' };
  const transient = all.find((r) => r.outcome === 'transient');
  if (transient) return { outcome: 'transient_failure', errorMessage: transient.error };
  const permanent = all.find((r) => r.outcome === 'permanent');
  if (permanent) return { outcome: 'permanent_failure', errorMessage: permanent.error };
  return { outcome: 'not_found' };
}
