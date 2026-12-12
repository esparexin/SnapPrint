import {
  AllowedMimeType,
  CustomerSessionResponse,
  PhotoAsset,
  UploadLimits,
} from '@snapprint/contracts';
import {
  isDocumentAccessible,
  isSupportedSmartPaperImage,
  resolveUploadMimeType,
} from '@snapprint/domain';
import { CustomerApiError, ensureCustomerSession } from '../../../src/customer-client';
import {
  deleteSessionPhoto,
  getPhotoPreviewUrl,
  listSessionPhotos,
  uploadPhotoBinary,
} from '../../../src/upload-client';
import { evictSessionPreview } from '../../../src/session-preview-cache';
import { uploadProgressFetch } from '../../../src/upload-progress-fetch';
import { UploadItem } from './photo-item-card';

export interface WorkflowFeedback {
  kind: 'success' | 'error';
  message: string;
}

export function inferUploadMimeType(file: { name: string; type?: string }): AllowedMimeType | null {
  return resolveUploadMimeType(file.name, file.type);
}

export function mapAssetsToUploadItems(
  assets: PhotoAsset[],
  slug: string,
  sessionId: string,
  token: string
): UploadItem[] {
  const now = new Date();
  return assets
    .filter((a) => isDocumentAccessible(a, now))
    .map((a) => ({
      id: a.assetId,
      file: new File([], a.originalFilename, { type: a.mimeType }),
      mimeType: a.mimeType,
      previewUrl: getPhotoPreviewUrl(slug, sessionId, a.assetId, token),
      status: 'completed',
      assetId: a.assetId,
      widthPx: a.widthPx,
      heightPx: a.heightPx,
      hasReliablePhysicalSize: a.hasReliablePhysicalSize,
      physicalWidthMm: a.physicalWidthMm,
      physicalHeightMm: a.physicalHeightMm,
      pageCount: a.pageCount || 1,
      expiresAt: a.expiresAt,
    }));
}

export function validateAndQueueFiles(
  files: File[],
  existingCount: number,
  createPreviewUrl: (file: File) => string = (f) => URL.createObjectURL(f),
  imageOnly = false
): {
  queued: Array<{ item: UploadItem; mimeType: AllowedMimeType }>;
  error: string | null;
} {
  const queued: Array<{ item: UploadItem; mimeType: AllowedMimeType }> = [];
  let error: string | null = null;

  for (const file of files) {
    if (existingCount + queued.length >= UploadLimits.maxFilesPerSession) {
      error = `Session limit reached: Maximum ${UploadLimits.maxFilesPerSession} files per session.`;
      break;
    }
    if (file.size > UploadLimits.maxFileSize) {
      error = `"${file.name}" exceeds the 50MB file size limit.`;
      continue;
    }
    const mimeType = inferUploadMimeType(file);
    if (!mimeType) {
      error = `"${file.name}" is not a supported document format (PDF, JPG, PNG, WebP).`;
      continue;
    }
    if (imageOnly && !isSupportedSmartPaperImage(file.name, mimeType)) {
      error = 'Only supported image formats (JPG, PNG, WebP, HEIC) can be added in Adjust.';
      continue;
    }
    queued.push({
      mimeType,
      item: {
        id: crypto.randomUUID(),
        file,
        mimeType,
        previewUrl: createPreviewUrl(file),
        status: 'pending',
      },
    });
  }

  return { queued, error };
}

function uploadSingleAsset(
  slug: string,
  sessionId: string,
  token: string,
  file: File,
  assetId: string,
  signal: AbortSignal,
  onProgress?: (percent: number) => void
): Promise<PhotoAsset> {
  const target = `/public/studios/${encodeURIComponent(slug)}/sessions/${encodeURIComponent(sessionId)}/assets/upload?assetId=${encodeURIComponent(assetId)}`;
  const transport =
    onProgress && typeof XMLHttpRequest !== 'undefined'
      ? uploadProgressFetch(onProgress)
      : undefined;
  return uploadPhotoBinary(target, file, token, signal, transport);
}

export function uploadDocumentWithSession(
  slug: string,
  sessionId: string,
  token: string,
  file: File,
  assetId: string,
  signal: AbortSignal,
  onSessionCreated?: (session: CustomerSessionResponse) => void,
  onProgress?: (percent: number) => void
): Promise<PhotoAsset> {
  if (sessionId && token) {
    return uploadSingleAsset(slug, sessionId, token, file, assetId, signal, onProgress);
  }
  return ensureCustomerSession(slug).then((fresh) => {
    if (signal.aborted) {
      throw new CustomerApiError('Upload cancelled by user', 0, 'UPLOAD_ABORTED');
    }
    onSessionCreated?.(fresh);
    return uploadSingleAsset(
      slug,
      fresh.session.sessionId,
      fresh.token,
      file,
      assetId,
      signal,
      onProgress
    );
  });
}

export function revokePreviewUrlIfBlob(url: string): void {
  if (
    url.startsWith('blob:') &&
    typeof URL !== 'undefined' &&
    typeof URL.revokeObjectURL === 'function'
  ) {
    URL.revokeObjectURL(url);
  }
}

export function abortAndRevokeItems(items: readonly UploadItem[]): void {
  items.forEach((i) => {
    i.abortController?.abort();
    revokePreviewUrlIfBlob(i.previewUrl);
  });
}

export async function deleteDocumentAsset(
  slug: string,
  sessionId: string,
  token: string,
  item: UploadItem
): Promise<void> {
  if (item.assetId) {
    await deleteSessionPhoto(slug, sessionId, item.assetId, token);
    evictSessionPreview(slug, sessionId, token, item.assetId);
  }
  revokePreviewUrlIfBlob(item.previewUrl);
}

export function makeCompletedUploadPatch(asset: PhotoAsset): Partial<UploadItem> {
  return {
    status: 'completed',
    assetId: asset.assetId,
    mimeType: asset.mimeType,
    widthPx: asset.widthPx,
    heightPx: asset.heightPx,
    hasReliablePhysicalSize: asset.hasReliablePhysicalSize,
    physicalWidthMm: asset.physicalWidthMm,
    physicalHeightMm: asset.physicalHeightMm,
    pageCount: asset.pageCount || 1,
    expiresAt: asset.expiresAt,
    abortController: undefined,
  };
}

export function syncSessionPhotos(
  slug: string,
  sessionId: string,
  token: string,
  onLoaded: (items: UploadItem[]) => void,
  signal?: AbortSignal
): void {
  listSessionPhotos(slug, sessionId, token, fetch, signal)
    .then((assets) => {
      if (!signal?.aborted) {
        onLoaded(mapAssetsToUploadItems(assets, slug, sessionId, token));
      }
    })
    .catch(() => {});
}

export function attachPickerCancelListener(
  pickerOpenRef: { current: boolean },
  focusTimerRef: { current: ReturnType<typeof setTimeout> | null },
  onCancelled?: () => void
): void {
  const onFocus = () => {
    window.removeEventListener('focus', onFocus);
    if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
    focusTimerRef.current = setTimeout(() => {
      if (pickerOpenRef.current) {
        pickerOpenRef.current = false;
        onCancelled?.();
      }
    }, 900);
  };
  window.addEventListener('focus', onFocus);
}
