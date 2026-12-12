'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  cacheSessionPreview,
  evictSessionPreview,
  getSessionPreview,
} from '../../src/session-preview-cache';
import { fetchSessionDocumentBlob } from '../../src/upload-client';

export function useCustomerDocumentPreview(
  slug: string,
  sessionId: string,
  assetId: string,
  token: string,
  localPreviewUrl?: string
) {
  const [blob, setBlob] = useState<Blob | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const retry = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    if (localPreviewUrl && localPreviewUrl.startsWith('blob:')) {
      let cancelled = false;
      setLoading(true);
      setError(null);
      setBlob(null);
      setBlobUrl(localPreviewUrl);
      setMimeType(null);
      fetch(localPreviewUrl)
        .then((res) => res.blob())
        .then((localBlob) => {
          if (cancelled) return;
          setBlob(localBlob);
          setMimeType(localBlob.type || null);
        })
        .catch(() => {
          // Keep blobUrl fallback if local blob URL cannot be read via fetch.
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
      return () => {
        cancelled = true;
      };
    }
    if (!slug || !sessionId || !assetId || !token) {
      setBlob(null);
      setBlobUrl(null);
      setMimeType(null);
      setLoading(false);
      setError('Session preview credentials are missing.');
      return;
    }

    const controller = new AbortController();
    let activeObjectUrl: string | null = null;
    setLoading(true);
    setError(null);
    setBlob(null);
    setBlobUrl(null);
    setMimeType(null);

    const cached = getSessionPreview(slug, sessionId, token, assetId);
    fetchSessionDocumentBlob(slug, sessionId, assetId, token, controller.signal, fetch, cached)
      .then((res) => {
        if (controller.signal.aborted) return;
        cacheSessionPreview(slug, sessionId, token, assetId, res);
        activeObjectUrl = URL.createObjectURL(res.blob);
        setBlob(res.blob);
        setBlobUrl(activeObjectUrl);
        setMimeType(res.mimeType);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        evictSessionPreview(slug, sessionId, token, assetId);
        setError(
          err instanceof Error ? err.message : 'Unable to render preview inline in this browser.'
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => {
      controller.abort();
      if (activeObjectUrl) URL.revokeObjectURL(activeObjectUrl);
    };
  }, [slug, sessionId, assetId, token, localPreviewUrl, attempt]);

  return { blob, blobUrl, mimeType, loading, error, retry };
}
