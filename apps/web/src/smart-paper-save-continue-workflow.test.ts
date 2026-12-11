import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRender } from 'react-dom/server';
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

import { SmartPaperPreviewSurface } from '../app/components/smart-paper-preview-surface';
import { DocumentOptionsGrid } from '../app/s/[slug]/document-options-grid';
import {
  reconcileDocumentConfigs,
  type UploadedDocInfo,
} from '../app/s/[slug]/document-print-workflow-helpers';
import { buildSyncedLayoutConfigs } from '../app/s/[slug]/storefront-document-actions';
import { useOrderPrintLimit } from '../app/s/[slug]/use-order-print-limit';
import { useOrderSummary } from '../app/s/[slug]/use-order-summary';
import { useSmartPaperAdjustment } from '../app/s/[slug]/use-smart-paper-adjustment';
import { useSmartPaperWorkflow } from '../app/s/[slug]/use-smart-paper-workflow';
import { loadDraftSmartPaperLayout } from './storefront-draft-storage';

const render = untypedRender as (el: React.ReactElement) => string;
const makeCfg = (
  assetId: string,
  sides: 'single_sided' | 'double_sided' = 'single_sided'
): DocumentPrintConfig => ({
  assetId,
  paperSize: 'A4',
  colorMode: 'black_and_white',
  sides,
  orientation: 'portrait',
  scaling: 'fit_to_page',
  pageSelection: 'all',
  copies: 1,
});

describe('Storefront Save & Continue continuous workflow', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetHooks();
    const m = new Map<string, string>();
    Object.defineProperty(globalThis, 'window', {
      value: {
        sessionStorage: {
          getItem: (k: string) => m.get(k) ?? null,
          setItem: (k: string, v: string) => void m.set(k, v),
          removeItem: (k: string) => void m.delete(k),
        },
      },
      configurable: true,
      writable: true,
    });
  });
  afterEach(() => (resetHooks(), vi.useRealTimers(), vi.restoreAllMocks()));

  it('combines 2 uploaded images via Adjust -> Save & Continue into 1 sheet without reverting', async () => {
    const [a1, a2] = ['asset_wf_one_12345678', 'asset_wf_two_12345678'];
    const docs: UploadedDocInfo[] = [
      {
        assetId: a1,
        filename: 'p1.jpg',
        pageCount: 1,
        previewUrl: '/img/1.jpg',
        widthPx: 600,
        heightPx: 800,
      },
      {
        assetId: a2,
        filename: 'p2.png',
        pageCount: 1,
        previewUrl: '/img/2.png',
        widthPx: 400,
        heightPx: 250,
      },
    ];
    let configs = docs.map((d) => makeCfg(d.assetId));
    const pageCounts = { [a1]: 1, [a2]: 1 };
    const quotes: Array<{ items: DocumentPrintConfig[]; smartPaperLayout?: SmartPaperLayout }> = [];
    global.fetch = vi.fn(async (_u, init) => {
      const b = JSON.parse(String(init?.body ?? '{}')) as (typeof quotes)[number];
      quotes.push(b);
      const hash = 'a'.repeat(64);
      const row = {
        documentPageCount: 1,
        selectedPagesCount: 1,
        sheetsCount: 1,
        unitPriceMinor: 200,
        subtotalMinor: 200,
      };
      const items = b.smartPaperLayout
        ? [
            {
              ...configs[0],
              ...row,
              filename: 'Smart Paper Layout — Copy 1 — Group 1.pdf',
              smartPaperLayoutHash: hash,
            },
          ]
        : b.items.map((c, idx) => ({ ...c, ...row, filename: `p${idx + 1}.jpg` }));
      const extra = b.smartPaperLayout
        ? {
            totalSheets: 1,
            totalAmountMinor: 200,
            smartPaperLayout: { layout: b.smartPaperLayout, layoutHash: hash },
          }
        : { totalSheets: 2, totalAmountMinor: 400 };
      return {
        ok: true,
        status: 200,
        json: async () => ({
          items,
          ...extra,
          currency: 'INR',
          calculatedAt: new Date().toISOString(),
        }),
      } as Response;
    });

    const caps = { isAutoPrintEnabled: true, autoPrintMaxPages: 1 } as never;
    const scope = { slug: 'naimisha', sessionId: 'sess_1', hasDocs: true };
    const stepWorkflow = (fn?: (sp: ReturnType<typeof useSmartPaperWorkflow>) => void) => {
      let sp!: ReturnType<typeof useSmartPaperWorkflow>;
      let limit!: ReturnType<typeof useOrderPrintLimit>;
      for (let i = 0; i < 3; i++) {
        hk.cur = 0;
        const active = reconcileDocumentConfigs(docs, configs);
        const sync = (l: SmartPaperLayout) =>
          (configs = buildSyncedLayoutConfigs('naimisha', 'sess_1', active, l).nextConfigs);
        sp = useSmartPaperWorkflow(active, pageCounts, () => {}, undefined, sync, undefined, scope);
        limit = useOrderPrintLimit(active, pageCounts, undefined, caps, sp.smartPaperLayout);
        useOrderSummary({
          slug: 'naimisha',
          sessionId: 'sess_1',
          token: 'tok',
          configs: active,
          pageCounts,
          smartPaperLayout: sp.smartPaperLayout,
          onOrderSubmitted: () => {},
        });
        flush();
        if (i === 0 && fn) fn(sp);
      }
      return { sp, limit };
    };

    const normal = stepWorkflow();
    expect(normal.sp.smartPaperLayout).toBeUndefined();
    expect(normal.limit.isOverLimit).toBe(true);
    await vi.advanceTimersByTimeAsync(300);
    expect(quotes.at(-1)?.smartPaperLayout).toBeUndefined();

    resetHooks();
    let confirmed: SmartPaperLayout | null = null;
    for (let r = 0; r < 3; r++) {
      hk.cur = 0;
      const ed = useSmartPaperAdjustment(docs, reconcileDocumentConfigs(docs, configs), pageCounts);
      flush();
      if (r === 0) {
        ed.setCardCrop(a1, { xRatio: 0.1, yRatio: 0.1, widthRatio: 0.5, heightRatio: 0.5 }, 0.75);
        ed.updatePlacement(0, { rotationDegrees: 90 });
      }
      if (r === 2) confirmed = ed.confirmLayout();
    }
    expect(confirmed?.placements).toHaveLength(2);
    expect(confirmed?.placements.every((p) => p.sheetNumber === 1)).toBe(true);

    resetHooks();
    const afterSave = stepWorkflow((sp) => sp.applyLayout(confirmed!));
    expect(afterSave.sp.editorOpen).toBe(false);
    expect(afterSave.sp.smartPaperLayout?.placements).toHaveLength(2);
    expect(afterSave.limit.isOverLimit).toBe(false);
    expect(loadDraftSmartPaperLayout('naimisha', 'sess_1')?.layout.placements).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(300);
    expect(quotes.at(-1)?.smartPaperLayout?.placements[0]?.rotationDegrees).toBe(90);

    const html = render(
      React.createElement(SmartPaperPreviewSurface, {
        layout: afterSave.sp.smartPaperLayout!,
        assetId: a1,
        docs,
      })
    );
    expect(html).toContain('/img/1.jpg');
    expect(html).toContain('/img/2.png');

    const onUpdate = vi.fn();
    render(
      React.createElement(DocumentOptionsGrid, {
        config: makeCfg(a1, 'double_sided'),
        pageCount: 1,
        smartPaperActive: true,
        onUpdate,
        capabilities: {
          supportedPaperSizes: ['A4'],
          supportedDuplexSizes: ['A4'],
          supportsBlackAndWhite: true,
          supportsDuplex: true,
        } as never,
      })
    );
    flush();
    expect(onUpdate).not.toHaveBeenCalled();
  });
});
