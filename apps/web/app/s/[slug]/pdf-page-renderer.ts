'use client';

export interface RenderedPdfPage {
  cacheKey: string;
  objectUrl: string;
  widthPx: number;
  heightPx: number;
}

interface CacheEntry {
  promise: Promise<RenderedPdfPage>;
  controller: AbortController;
  refs: number;
  result?: RenderedPdfPage;
}

const MAX_CACHE_ENTRIES = 24;
const pageCache = new Map<string, CacheEntry>();

function evictUnusedCacheEntries() {
  if (pageCache.size <= MAX_CACHE_ENTRIES) return;
  for (const [key, entry] of pageCache.entries()) {
    if (entry.refs <= 0) {
      entry.controller.abort();
      if (entry.result) URL.revokeObjectURL(entry.result.objectUrl);
      pageCache.delete(key);
      if (pageCache.size <= MAX_CACHE_ENTRIES) break;
    }
  }
}

export function buildPdfPageCacheKey(url: string, pageNumber: number, maxEdgePx: number): string {
  return `${url}#page=${pageNumber}&edge=${maxEdgePx}`;
}

async function renderPdfPageOnce(
  url: string,
  pageNumber: number,
  maxEdgePx: number,
  signal?: AbortSignal
): Promise<RenderedPdfPage> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    throw new Error('PDF rendering requires a browser environment.');
  }
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/legacy/build/pdf.worker.min.mjs',
      import.meta.url
    ).toString();
  }
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  const loadingTask = pdfjs.getDocument({ url, disableAutoFetch: true, disableStream: true });
  const abortHandler = () => {
    void loadingTask.destroy().catch(() => {});
  };
  signal?.addEventListener('abort', abortHandler, { once: true });

  const pdf = await loadingTask.promise;
  try {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const safePage = Math.max(1, Math.min(pdf.numPages, Math.floor(pageNumber)));
    const page = await pdf.getPage(safePage);
    try {
      const baseVp = page.getViewport({ scale: 1 });
      const longestEdge = Math.max(baseVp.width, baseVp.height, 1);
      const scale = Math.min(2, Math.max(0.25, maxEdgePx / longestEdge));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context is unavailable.');

      const renderTask = page.render({ canvasContext: ctx, viewport, canvas });
      const onAbortRender = () => renderTask.cancel();
      signal?.addEventListener('abort', onAbortRender, { once: true });
      try {
        await renderTask.promise;
      } finally {
        signal?.removeEventListener('abort', onAbortRender);
      }
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      const widthPx = canvas.width;
      const heightPx = canvas.height;
      canvas.width = 0;
      canvas.height = 0;
      if (!blob) throw new Error('Failed to encode rendered PDF page.');

      return {
        cacheKey: buildPdfPageCacheKey(url, safePage, maxEdgePx),
        objectUrl: URL.createObjectURL(blob),
        widthPx,
        heightPx,
      };
    } finally {
      page.cleanup();
    }
  } finally {
    signal?.removeEventListener('abort', abortHandler);
    await pdf.cleanup().catch(() => {});
    await loadingTask.destroy().catch(() => {});
  }
}

export function retainRenderedPdfPage(
  url: string,
  pageNumber: number,
  maxEdgePx = 1000
): Promise<RenderedPdfPage> {
  const key = buildPdfPageCacheKey(url, pageNumber, maxEdgePx);
  let entry = pageCache.get(key);
  if (!entry) {
    const controller = new AbortController();
    const promise = renderPdfPageOnce(url, pageNumber, maxEdgePx, controller.signal).then(
      (res) => {
        if (entry) entry.result = res;
        return res;
      },
      (err) => {
        if (pageCache.get(key) === entry) pageCache.delete(key);
        throw err;
      }
    );
    entry = { promise, controller, refs: 0 };
    pageCache.set(key, entry);
  }
  entry.refs += 1;
  evictUnusedCacheEntries();
  return entry.promise;
}

export function releaseRenderedPdfPage(cacheKey: string): void {
  const entry = pageCache.get(cacheKey);
  if (!entry) return;
  entry.refs = Math.max(0, entry.refs - 1);
  if (entry.refs === 0 && !entry.result) {
    entry.controller.abort();
    pageCache.delete(cacheKey);
    return;
  }
  evictUnusedCacheEntries();
}
