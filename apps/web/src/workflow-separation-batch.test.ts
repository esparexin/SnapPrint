import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DocumentPrintConfig, SmartPaperLayout } from '@snapprint/contracts';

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
import { buildSyncedLayoutConfigs } from '../app/s/[slug]/storefront-document-actions';
import { useSmartPaperSettings } from '../app/s/[slug]/use-smart-paper-settings';
import { loadDraftSmartPaperLayout } from './storefront-draft-storage';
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

describe('Storefront mixed batch & placement isolation', () => {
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

  it('keeps saved edits through settings changes and only clears them after confirmation', () => {
    const assets = ['asset_img_1_12345678', 'asset_img_2_12345678'];
    const docs = assets.map((assetId) => ({ assetId, filename: 'photo.jpg', pageCount: 1 }));
    const counts = Object.fromEntries(assets.map((assetId) => [assetId, 1]));
    let configs = reconcileDocumentConfigs(docs, []);
    const render = () => {
      hk.cur = 0;
      const sp = useSmartPaperWorkflow(
        configs,
        counts,
        vi.fn(),
        undefined,
        (layout, _, orientation) => {
          configs = buildSyncedLayoutConfigs(
            'demo',
            'sess_1',
            configs,
            layout,
            undefined,
            orientation
          ).nextConfigs;
        },
        undefined,
        { slug: 'demo', sessionId: 'sess_1', hasDocs: true },
        docs
      );
      const settings = useSmartPaperSettings(sp, configs, counts, (id, updated) => {
        configs = configs.map((c) => (c.assetId === id ? updated : c));
      });
      flush();
      return { sp, settings };
    };
    const layout = makeTwoImageLayout(assets[0]!, assets[1]!);
    render().sp.applyLayout(layout);
    render().settings.onUpdateConfig(assets[0]!, { ...configs[0]!, colorMode: 'color' });
    const updated = render().sp.smartPaperLayout;
    expect(updated?.groups?.[0]?.colorMode).toBe('color');
    expect(updated?.placements).toEqual(layout.placements);
    expect(configs.map((c) => c.colorMode)).toEqual(['color', 'color']);
    expect(loadDraftSmartPaperLayout('demo', 'sess_1')?.layout).toEqual(updated);
    resetHooks();
    const changeScaling = () =>
      render().settings.onUpdateConfig(assets[0]!, { ...configs[0]!, scaling: 'actual_size' });
    changeScaling();
    render().settings.resetConfirmation?.onClose();
    expect(render().sp.smartPaperLayout).toEqual(updated);
    changeScaling();
    const pending = render();
    expect(pending.settings.resetConfirmation?.reason).toContain('custom image sizes');
    pending.settings.resetConfirmation?.onConfirm();
    expect(render().sp.smartPaperLayout).toBeUndefined();
    expect(loadDraftSmartPaperLayout('demo', 'sess_1')).toBeNull();
    expect(configs[0]?.scaling).toBe('actual_size');
  });

  it('queues batch images deterministically while isolating PDFs and preserving existing layout on cancel', () => {
    const [img1, img2, img3, img4, pdfId] = [
      'asset_img_1_12345678',
      'asset_img_2_12345678',
      'asset_img_3_12345678',
      'asset_img_4_12345678',
      'asset_pdf_5_12345678',
    ];
    let docs: UploadedDocInfo[] = [
      { assetId: img1, filename: 'p1.jpg', mimeType: 'image/jpeg', pageCount: 1 },
      { assetId: img2, filename: 'p2.png', mimeType: 'image/png', pageCount: 1 },
    ];
    let configs: DocumentPrintConfig[] = reconcileDocumentConfigs(docs, []);
    const counts: Record<string, number> = {
      [img1]: 1,
      [img2]: 1,
      [img3]: 1,
      [img4]: 1,
      [pdfId]: 4,
    };
    const removed: string[] = [];
    const inherited: string[] = [];
    let sp!: ReturnType<typeof useSmartPaperWorkflow>;
    const step = (fn?: (s: ReturnType<typeof useSmartPaperWorkflow>) => void) => {
      hk.cur = 0;
      sp = useSmartPaperWorkflow(
        configs,
        counts,
        () => {},
        (id) => void removed.push(id),
        undefined,
        (id) => inherited.push(id),
        { slug: 'demo', sessionId: 'sess_1', hasDocs: true },
        docs
      );
      flush();
      fn?.(sp);
    };

    const layout = makeTwoImageLayout(img1, img2);
    step((s) => s.applyLayout(layout));
    step();
    expect(sp.smartPaperLayout).toBeDefined();

    sp.handleAssetUploaded(pdfId, false);
    sp.handleAssetUploaded(img3, true);
    sp.handleAssetUploaded(img4, true);
    docs = [
      ...docs,
      { assetId: img3, filename: 'p3.jpg', mimeType: 'image/jpeg', pageCount: 1 },
      { assetId: img4, filename: 'p4.png', mimeType: 'image/png', pageCount: 1 },
      { assetId: pdfId, filename: 'manual.pdf', mimeType: 'application/pdf', pageCount: 4 },
    ];
    configs = reconcileDocumentConfigs(docs, configs);
    step();

    expect(sp.pendingAddAssetId).toBe(img3);
    expect(sp.pendingExcludeIds).toEqual([img3, img4]);
    expect(sp.smartPaperLayout).toBeDefined();
    expect(sp.previewAssetId).toBe(pdfId);

    step((s) => s.cancelPendingAdd());
    step();
    expect(removed).toEqual([img3]);
    expect(sp.pendingAddAssetId).toBe(img4);
    expect(sp.smartPaperLayout).toBeDefined();

    step((s) => s.resolvePendingAdd('same_page'));
    step();
    expect(sp.editorOpen).toBe(true);
    step((s) => s.handleAssetUploaded(pdfId, false));
    step((s) => s.closeEditor());
    step();
    expect(inherited).toEqual([]);
    expect(removed).not.toContain(pdfId);
    expect(removed).toContain(img4);
  });
});
