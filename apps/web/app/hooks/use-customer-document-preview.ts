'use client';

import { useEffect, useState } from 'react';
import { fetchSessionDocumentBlob } from '../../src/upload-client';

export function useCustomerDocumentPreview(
  slug: string,
  sessionId: string,
  assetId: string,
  token: string
) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!slug || !sessionId || !assetId || !token) {
      setBlobUrl(null);
      setLoading(false);
      setError('Session preview credentials are missing.');
      return;
    }

    const controller = new AbortController();
    let activeObjectUrl: string | null = null;
    setLoading(true);
    setError(null);
    setBlobUrl(null);

    fetchSessionDocumentBlob(slug, sessionId, assetId, token, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        activeObjectUrl = URL.createObjectURL(res.blob);
        setBlobUrl(activeObjectUrl);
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
  }, [slug, sessionId, assetId, token]);

  return { blobUrl, loading, error };
}
