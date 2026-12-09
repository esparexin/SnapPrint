'use client';

import { useCallback, useEffect, useState } from 'react';
import { fetchSessionDocumentBlob } from '../../src/upload-client';

export function useCustomerDocumentPreview(
  slug: string,
  sessionId: string,
  assetId: string,
  token: string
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

    fetchSessionDocumentBlob(slug, sessionId, assetId, token, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        activeObjectUrl = URL.createObjectURL(res.blob);
        setBlob(res.blob);
        setBlobUrl(activeObjectUrl);
        setMimeType(res.mimeType);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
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
  }, [slug, sessionId, assetId, token, attempt]);

  return { blob, blobUrl, mimeType, loading, error, retry };
}
