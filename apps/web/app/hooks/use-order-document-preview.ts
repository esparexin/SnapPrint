'use client';

import { useEffect, useRef, useState } from 'react';
import { fetchOperatorDocumentBlob, OrderApiError } from '../../src/order-client';

import { operatorRequestKey } from '../../src/operator-requests';
import { useServerRequest } from './use-server-request';

export function mapPreviewError(err: unknown): string {
  if (err instanceof OrderApiError) {
    if (err.statusCode === 403 || err.code === 'PAYMENT_REQUIRED_BEFORE_PRINT') {
      return 'Payment is required before previewing or downloading order documents.';
    }
    if (err.statusCode === 410 || err.code === 'DOCUMENT_DELETED') {
      return 'Document preview is unavailable because this file was permanently deleted.';
    }
    if (err.statusCode === 404) {
      return 'Document binary was not found in private storage or order does not exist.';
    }
    return err.message || 'Failed to load document preview.';
  }
  return err instanceof Error ? err.message : 'Failed to connect to preview service.';
}

export function useOrderDocumentPreview(
  studioId: string,
  orderId: string,
  assetId: string,
  disabled: boolean,
  onUnavailable?: (assetId: string) => void
) {
  const preview = useServerRequest(
    disabled ? null : operatorRequestKey(studioId, 'preview', orderId, assetId),
    (signal) => fetchOperatorDocumentBlob(studioId, orderId, assetId, fetch, signal),
    { retainMs: 0 }
  );
  const blob = preview.error || preview.fetching ? null : (preview.data?.blob ?? null);
  const [objectUrl, setObjectUrl] = useState<{ blob: Blob; url: string } | null>(null);
  const unavailable = useRef(onUnavailable);
  unavailable.current = onUnavailable;

  useEffect(() => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    setObjectUrl({ blob, url });
    return () => URL.revokeObjectURL(url);
  }, [blob]);

  useEffect(() => {
    if (preview.error instanceof OrderApiError && preview.error.statusCode === 404) {
      unavailable.current?.(assetId);
    }
  }, [assetId, preview.error]);

  return {
    blob,
    blobUrl: objectUrl?.blob === blob ? (objectUrl?.url ?? null) : null,
    mimeType: preview.data?.mimeType ?? null,
    loading: preview.loading || preview.fetching,
    error: preview.error ? mapPreviewError(preview.error) : null,
    loadPreview: () => preview.refresh().catch(() => {}),
  };
}
