import { UploadLimits } from '@snapprint/contracts';
import type { SessionPreviewBlob } from './upload-client';

type Scope = { slug: string; sessionId: string; token: string };
let scope: Scope | undefined;
const previews = new Map<string, SessionPreviewBlob>();
let bytes = 0;

function matches(slug: string, sessionId: string, token: string) {
  return scope?.slug === slug && scope.sessionId === sessionId && scope.token === token;
}

export function openSessionPreviewCache(slug: string, sessionId: string, token: string) {
  if (matches(slug, sessionId, token)) return;
  previews.clear();
  bytes = 0;
  scope = { slug, sessionId, token };
}

export function closeSessionPreviewCache(slug: string, sessionId: string, token: string) {
  if (matches(slug, sessionId, token)) openSessionPreviewCache('', '', '');
}

export function getSessionPreview(slug: string, sessionId: string, token: string, assetId: string) {
  return matches(slug, sessionId, token) ? previews.get(assetId) : undefined;
}

export function evictSessionPreview(
  slug: string,
  sessionId: string,
  token: string,
  assetId: string
) {
  const cached = getSessionPreview(slug, sessionId, token, assetId);
  if (!cached) return;
  previews.delete(assetId);
  bytes -= cached.blob.size;
}

export function cacheSessionPreview(
  slug: string,
  sessionId: string,
  token: string,
  assetId: string,
  preview: SessionPreviewBlob
) {
  if (
    !matches(slug, sessionId, token) ||
    !preview.etag ||
    preview.blob.size > UploadLimits.maxFileSize
  )
    return;
  evictSessionPreview(slug, sessionId, token, assetId);
  for (const id of previews.keys()) {
    if (bytes + preview.blob.size <= UploadLimits.maxFileSize) break;
    evictSessionPreview(slug, sessionId, token, id);
  }
  previews.set(assetId, preview);
  bytes += preview.blob.size;
}
