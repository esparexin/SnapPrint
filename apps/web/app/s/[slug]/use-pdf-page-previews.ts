'use client';

import { useEffect, useMemo, useState } from 'react';
import type { UploadedDocInfo } from './document-print-workflow-helpers';
import {
  buildPdfPageCacheKey,
  releaseRenderedPdfPage,
  RenderedPdfPage,
  retainRenderedPdfPage,
} from './pdf-page-renderer';

export interface PdfPageRequest {
  key: string;
  url: string;
  pageNumber: number;
  maxEdgePx?: number;
}

export function buildPdfAspectRequests(docs: UploadedDocInfo[]): PdfPageRequest[] {
  return docs
    .filter((d) => d.filename.toLowerCase().endsWith('.pdf') && !d.widthPx && d.previewUrl)
    .map((d) => ({ key: d.assetId, url: d.previewUrl!, pageNumber: 1, maxEdgePx: 480 }));
}

export function buildVisiblePdfRequests(
  visible: ReadonlyArray<{ p: { assetId: string; pageNumber: number } }>,
  docs: UploadedDocInfo[]
): PdfPageRequest[] {
  const reqs: PdfPageRequest[] = [];
  const seen = new Set<string>();
  for (const { p } of visible) {
    const doc = docs.find((d) => d.assetId === p.assetId);
    const key = `${p.assetId}:${p.pageNumber}`;
    if (doc?.filename.toLowerCase().endsWith('.pdf') && doc.previewUrl && !seen.has(key)) {
      seen.add(key);
      reqs.push({ key, url: doc.previewUrl, pageNumber: p.pageNumber, maxEdgePx: 720 });
    }
  }
  return reqs;
}

export function usePdfPagePreviews(requests: ReadonlyArray<PdfPageRequest>) {
  const [pages, setPages] = useState<Record<string, RenderedPdfPage>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  const requestSig = useMemo(
    () => requests.map((r) => `${r.key}:${r.url}:${r.pageNumber}:${r.maxEdgePx ?? 1000}`).join('|'),
    [requests]
  );

  useEffect(() => {
    if (requests.length === 0) {
      setPages({});
      setErrors({});
      setLoading(false);
      return;
    }

    const retainedKeys = requests.map((req) =>
      buildPdfPageCacheKey(req.url, req.pageNumber, req.maxEdgePx ?? 1000)
    );
    let cancelled = false;
    setLoading(true);

    Promise.all(
      requests.map(async (req) => {
        const edge = req.maxEdgePx ?? 1000;
        try {
          const rendered = await retainRenderedPdfPage(req.url, req.pageNumber, edge);
          return cancelled ? null : { key: req.key, rendered, error: null as string | null };
        } catch (cause) {
          if (cancelled) return null;
          return {
            key: req.key,
            rendered: null as RenderedPdfPage | null,
            error: cause instanceof Error ? cause.message : 'PDF preview unavailable',
          };
        }
      })
    ).then((results) => {
      if (cancelled) return;
      const nextPages: Record<string, RenderedPdfPage> = {};
      const nextErrors: Record<string, string> = {};
      for (const item of results) {
        if (!item) continue;
        if (item.rendered) nextPages[item.key] = item.rendered;
        if (item.error) nextErrors[item.key] = item.error;
      }
      setPages(nextPages);
      setErrors(nextErrors);
      setLoading(false);
    });

    return () => {
      cancelled = true;
      for (const cacheKey of retainedKeys) {
        releaseRenderedPdfPage(cacheKey);
      }
    };
  }, [requestSig]);

  return { pages, errors, loading };
}
