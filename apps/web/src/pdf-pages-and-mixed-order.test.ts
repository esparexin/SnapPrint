import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DocumentPrintConfig, QuoteResponse, SmartPaperLayout } from '@snapprint/contracts';
import { isCompatibleSmartPaperQuote } from '@snapprint/domain';

const hk = { slots: [] as unknown[], cur: 0, eff: [] as Array<() => void> };
const resetHooks = () => ((hk.slots = []), (hk.cur = 0), (hk.eff = []));
const flush = () => hk.eff.splice(0).forEach((run) => run());
const diff = (p?: unknown[], n?: unknown[]) =>
  !p || !n || p.length !== n.length || n.some((v, i) => !Object.is(v, p[i]));

vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  const slot = (init: unknown) => {
    const i = hk.cur++;
    if (!(i in hk.slots))
      hk.slots[i] = typeof init === 'function' ? (init as () => unknown)() : init;
    return [i, hk.slots[i]] as const;
  };
  return {
    ...actual,
    default: actual,
    useState: (init: unknown) => {
      const [i, cur] = slot(init);
      return [
        cur,
        (u: unknown) =>
          void (hk.slots[i] =
            typeof u === 'function' ? (u as (p: unknown) => unknown)(hk.slots[i]) : u),
      ];
    },
    useRef: (init: unknown) => slot({ current: init })[1],
    useMemo: (fn: () => unknown, deps?: unknown[]) => {
      const i = hk.cur++;
      const p = hk.slots[i] as { v: unknown; d?: unknown[] } | undefined;
      if (!p || diff(p.d, deps)) hk.slots[i] = { v: fn(), d: deps };
      return (hk.slots[i] as { v: unknown }).v;
    },
    useCallback: (fn: unknown) => fn,
    useEffect: (run: () => void, deps?: unknown[]) => {
      const i = hk.cur++;
      if (deps === undefined || diff(hk.slots[i] as unknown[], deps)) {
        hk.slots[i] = deps;
        hk.eff.push(run);
      }
    },
  };
});

import {
  reconcileDocumentConfigs,
  type UploadedDocInfo,
} from '../app/s/[slug]/document-print-workflow-helpers';
import { validateAndQueueFiles } from '../app/s/[slug]/document-upload-helpers';
import { buildSyncedLayoutConfigs } from '../app/s/[slug]/storefront-document-actions';
import { useOrderPrintLimit } from '../app/s/[slug]/use-order-print-limit';
import { useSmartPaperWorkflow } from '../app/s/[slug]/use-smart-paper-workflow';

function makeTwoImageLayout(img1: string, img2: string): SmartPaperLayout {
  return {
    version: 1,
    paperSize: 'A4',
    paperWidthMm: 210,
    paperHeightMm: 297,
    colorMode: 'black_and_white',
    sides: 'single_sided',
    copies: 1,
    sources: [img1, img2].map((id) => ({
      assetId: id,
      pageSelection: 'all',
      copies: 1,
      groupId: 'cmb_1',
    })),
    groups: [
      {
        groupId: 'cmb_1',
        paperSize: 'A4',
        paperWidthMm: 210,
        paperHeightMm: 297,
        colorMode: 'black_and_white',
        sides: 'single_sided',
        sourceAssetIds: [img1, img2],
      },
    ],
    placements: [img1, img2].map((id, i) => ({
      assetId: id,
      pageNumber: 1,
      sourceCopyNumber: 1,
      sheetNumber: 1,
      side: 'front' as const,
      xMm: i * 100,
      yMm: 0,
      widthMm: 90,
      heightMm: 60,
      rotationDegrees: 0 as const,
      groupId: 'cmb_1',
    })),
  };
}

describe('Mixed image and PDF Smart Paper workflow isolation', () => {
  beforeEach(() => {
    resetHooks();
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, 'window', {
      value: {
        sessionStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => void store.set(k, v),
          removeItem: (k: string) => void store.delete(k),
        },
      },
      configurable: true,
      writable: true,
    });
  });
  afterEach(() => (resetHooks(), vi.restoreAllMocks()));

  it('isolates PDFs from image Smart Paper layouts, rejects in-editor PDFs, and supports mixed quotes', () => {
    const [img1, img2, pdfId] = [
      'asset_img_1_12345678',
      'asset_img_2_12345678',
      'asset_pdf_5_12345678',
    ];
    const docs: UploadedDocInfo[] = [
      { assetId: img1, filename: 'p1.jpg', mimeType: 'image/jpeg', pageCount: 1 },
      { assetId: img2, filename: 'p2.png', mimeType: 'image/png', pageCount: 1 },
      { assetId: pdfId, filename: 'notes.pdf', mimeType: 'application/pdf', pageCount: 5 },
    ];
    let configs: DocumentPrintConfig[] = reconcileDocumentConfigs(docs, []).map((c) =>
      c.assetId === pdfId ? { ...c, pageSelection: '1,3,5' } : c
    );
    const layout = makeTwoImageLayout(img1, img2);
    const synced = buildSyncedLayoutConfigs(
      'demo',
      'sess_1',
      configs,
      layout,
      new Set([img1, img2])
    );
    expect(synced.detachedIds).toEqual([]);
    expect(synced.nextConfigs.find((c) => c.assetId === pdfId)?.pageSelection).toBe('1,3,5');

    const counts = { [img1]: 1, [img2]: 1, [pdfId]: 5 };
    let sp!: ReturnType<typeof useSmartPaperWorkflow>;
    const step = (fn?: (s: ReturnType<typeof useSmartPaperWorkflow>) => void) => {
      hk.cur = 0;
      sp = useSmartPaperWorkflow(
        configs,
        counts,
        () => {},
        undefined,
        undefined,
        undefined,
        { slug: 'demo', sessionId: 'sess_1', hasDocs: true },
        docs
      );
      flush();
      fn?.(sp);
    };
    step((s) => s.applyLayout(layout));
    step();
    expect(sp.smartPaperLayout).toBeDefined();
    configs = configs.map((c) => (c.assetId === pdfId ? { ...c, pageSelection: '1-3' } : c));
    step();
    expect(sp.smartPaperLayout).toBeDefined();
    step((s) => s.handleAssetUploaded('asset_pdf_new_12345', false));
    step();
    expect(sp.pendingAddAssetId).toBeNull();
    expect(sp.previewAssetId).toBe('asset_pdf_new_12345');

    const rejected = validateAndQueueFiles(
      [new File(['%PDF'], 'doc.pdf', { type: 'application/pdf' })],
      0,
      () => 'blob:x',
      true
    );
    expect(rejected.queued).toHaveLength(0);
    expect(rejected.error).toContain('Only supported image formats');

    const mixedQuote: QuoteResponse = {
      items: [
        {
          itemId: 'sp_hash_copy_001_group_01',
          assetId: img1,
          filename: 'Smart Paper Layout — Copy 1 — Group 1.pdf',
          paperSize: 'A4',
          colorMode: 'black_and_white',
          sides: 'single_sided',
          orientation: 'portrait',
          scaling: 'fit_to_page',
          pageSelection: 'all',
          copies: 1,
          documentPageCount: 1,
          selectedPagesCount: 1,
          sheetsCount: 1,
          unitPriceMinor: 200,
          subtotalMinor: 200,
          smartPaperLayoutHash: 'a'.repeat(64),
        },
        {
          assetId: pdfId,
          filename: 'notes.pdf',
          paperSize: 'A4',
          colorMode: 'black_and_white',
          sides: 'single_sided',
          orientation: 'portrait',
          scaling: 'fit_to_page',
          pageSelection: '1-3',
          copies: 1,
          documentPageCount: 5,
          selectedPagesCount: 3,
          sheetsCount: 3,
          unitPriceMinor: 200,
          subtotalMinor: 600,
        },
      ],
      totalSheets: 4,
      totalAmountMinor: 800,
      currency: 'INR',
      calculatedAt: new Date().toISOString(),
      smartPaperLayout: { layout, layoutHash: 'a'.repeat(64) },
    };
    expect(isCompatibleSmartPaperQuote(layout, mixedQuote)).toBe(true);

    hk.cur = 0;
    expect(
      useOrderPrintLimit(configs, counts, undefined, { autoPrintMaxPages: 3 } as never, layout)
        .isOverLimit
    ).toBe(true);
  });
});
