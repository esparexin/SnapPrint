import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DocumentPrintConfig, StudioPublicCapabilities } from '@snapprint/contracts';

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
  createDefaultConfig,
  type UploadedDocInfo,
} from '../app/s/[slug]/document-print-workflow-helpers.js';
import type { UploadItem } from '../app/s/[slug]/photo-item-card.js';
import { useSmartPaperWorkflow } from '../app/s/[slug]/use-smart-paper-workflow.js';
import { useStorefrontNavigation } from '../app/s/[slug]/use-storefront-navigation.js';

const caps: StudioPublicCapabilities = {
  supportedPaperSizes: ['A4'],
  supportsColor: false,
  supportsBlackAndWhite: true,
  supportsDuplex: false,
  supportedDuplexSizes: [],
};

const makeDoc = (assetId: string, filename: string, pageCount = 1): UploadedDocInfo => ({
  assetId,
  filename,
  mimeType: filename.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg',
  pageCount,
});

const makeItem = (
  doc: UploadedDocInfo,
  status: UploadItem['status'] = 'completed'
): UploadItem => ({
  id: doc.assetId,
  file: new File(['x'], doc.filename, { type: doc.mimeType }),
  mimeType: doc.mimeType as UploadItem['mimeType'],
  previewUrl: '',
  status,
  assetId: status === 'completed' ? doc.assetId : undefined,
  pageCount: doc.pageCount,
});

describe('Phase 3: Navigation Hook & Upload Modal Suppression', () => {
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

  afterEach(() => {
    resetHooks();
    vi.restoreAllMocks();
  });

  it('does not auto-open preview modal when an asset finishes uploading outside Smart Paper', () => {
    const img = makeDoc('asset_img_999999999', 'photo.jpg');
    const cfg = createDefaultConfig(img.assetId, caps, img);
    let sp!: ReturnType<typeof useSmartPaperWorkflow>;
    for (let i = 0; i < 2; i++) {
      hk.cur = 0;
      sp = useSmartPaperWorkflow([cfg], { [img.assetId]: 1 }, () => {});
      flush();
      if (i === 0) sp.handleAssetUploaded(img.assetId, true);
    }
    expect(sp.previewAssetId).toBeNull();
  });

  it('auto-advances upload -> configure, supports Back, and routes newly added files to configure', () => {
    const img = makeDoc('asset_img_111111111', 'photo.jpg');
    const pdf = makeDoc('asset_pdf_222222222', 'doc.pdf', 3);
    const imgCfg = createDefaultConfig(img.assetId, caps, img);
    const pdfCfg: DocumentPrintConfig = {
      ...createDefaultConfig(pdf.assetId, caps, pdf),
      pageSelection: '1-2',
    };

    const runNav = (
      items: UploadItem[],
      docs: UploadedDocInfo[],
      configs: DocumentPrintConfig[],
      act?: (n: ReturnType<typeof useStorefrontNavigation>) => void
    ) => {
      let nav!: ReturnType<typeof useStorefrontNavigation>;
      for (let i = 0; i < 3; i++) {
        hk.cur = 0;
        nav = useStorefrontNavigation({
          items,
          docs,
          activeConfigs: configs,
          pageCounts: Object.fromEntries(docs.map((d) => [d.assetId, d.pageCount])),
          capabilities: caps,
          isEditorOpen: false,
        });
        flush();
        if (i === 0 && act) act(nav);
      }
      return nav;
    };

    // 1. Initial upload state -> uploading -> completed -> auto-advance to configure
    let nav = runNav([], [], []);
    expect(nav.workflow.stage).toBe('upload');
    nav = runNav([makeItem(img, 'uploading')], [], []);
    expect(nav.workflow.stage).toBe('upload');
    nav = runNav([makeItem(img, 'completed')], [img], [imgCfg]);
    expect(nav.workflow.stage).toBe('configure');
    expect(nav.workflow.canGoBack).toBe(false);
    expect(nav.workflow.activeAssetId).toBe(img.assetId);

    // 2. Continue to Preview, Continue to Order, Close returns Order -> Preview -> Configure
    nav = runNav([makeItem(img)], [img], [imgCfg], (n) => n.handleContinue());
    expect(nav.workflow.stage).toBe('preview');
    nav = runNav([makeItem(img)], [img], [imgCfg], (n) => n.handleContinue());
    expect(nav.workflow.stage).toBe('order');
    nav = runNav([makeItem(img)], [img], [imgCfg], (n) => n.handleBack());
    expect(nav.workflow.stage).toBe('preview');

    // 3. Adding a PDF while in preview switches to configure focusing the new PDF; Close returns to file list
    nav = runNav([makeItem(img), makeItem(pdf)], [img, pdf], [imgCfg, pdfCfg]);
    expect(nav.workflow.stage).toBe('configure');
    expect(nav.workflow.activeAssetId).toBe(pdf.assetId);
    expect(nav.workflow.isConfigureExpanded).toBe(true);
    expect(nav.workflow.canGoBack).toBe(false);

    nav = runNav([makeItem(img), makeItem(pdf)], [img, pdf], [imgCfg, pdfCfg], (n) =>
      n.handleContinue()
    );
    expect(nav.workflow.stage).toBe('preview');
    nav = runNav([makeItem(img), makeItem(pdf)], [img, pdf], [imgCfg, pdfCfg], (n) =>
      n.handleBack()
    );
    expect(nav.workflow.stage).toBe('configure');
    expect(nav.workflow.isConfigureExpanded).toBe(false);

    nav = runNav([makeItem(img), makeItem(pdf)], [img, pdf], [imgCfg, pdfCfg], (n) =>
      n.selectItem(img.assetId)
    );
    expect(nav.workflow.isConfigureExpanded).toBe(true);
    expect(nav.workflow.activeAssetId).toBe(img.assetId);
  });
});
