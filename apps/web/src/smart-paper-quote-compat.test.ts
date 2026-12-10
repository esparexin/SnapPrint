import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DocumentPrintConfig, SmartPaperLayout } from '@snapprint/contracts';

const hookRuntime = {
  slots: [] as unknown[],
  cursor: 0,
  pendingEffects: [] as Array<{ idx: number; run: () => void | (() => void) }>,
  cleanups: new Map<number, () => void>(),
  onUpdate: () => {},
};
const resetHooks = () => {
  for (const c of hookRuntime.cleanups.values()) c();
  hookRuntime.slots = [];
  hookRuntime.cursor = 0;
  hookRuntime.pendingEffects = [];
  hookRuntime.cleanups.clear();
  hookRuntime.onUpdate = () => {};
};
const flushEffects = () => {
  for (const e of hookRuntime.pendingEffects.splice(0)) {
    hookRuntime.cleanups.get(e.idx)?.();
    const cl = e.run();
    if (typeof cl === 'function') hookRuntime.cleanups.set(e.idx, cl);
  }
};
const depsChanged = (p?: unknown[], n?: unknown[]) =>
  !p || !n || p.length !== n.length || n.some((v, i) => !Object.is(v, p[i]));

vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  return {
    ...actual,
    default: actual,
    useState: (init: unknown) => {
      const idx = hookRuntime.cursor++;
      if (!(idx in hookRuntime.slots))
        hookRuntime.slots[idx] = typeof init === 'function' ? (init as () => unknown)() : init;
      return [
        hookRuntime.slots[idx],
        (u: unknown) => {
          const prev = hookRuntime.slots[idx];
          const next = typeof u === 'function' ? (u as (p: unknown) => unknown)(prev) : u;
          if (!Object.is(prev, next)) {
            hookRuntime.slots[idx] = next;
            hookRuntime.onUpdate();
          }
        },
      ];
    },
    useEffect: (effect: () => void | (() => void), deps?: unknown[]) => {
      const idx = hookRuntime.cursor++;
      if (deps === undefined || depsChanged(hookRuntime.slots[idx] as unknown[], deps)) {
        hookRuntime.slots[idx] = deps;
        hookRuntime.pendingEffects.push({ idx, run: effect });
      }
    },
  };
});

import { OrderSummaryCard } from '../app/s/[slug]/order-summary-card';
import { requestPrintQuote, submitPrintOrder } from './order-client';

const tick = async (ms = 0) => {
  await vi.advanceTimersByTimeAsync(ms);
  await Promise.resolve();
  flushEffects();
};

const layout: SmartPaperLayout = {
  version: 1,
  paperSize: 'A4',
  paperWidthMm: 210,
  paperHeightMm: 297,
  colorMode: 'black_and_white',
  sides: 'single_sided',
  copies: 1,
  sources: [
    { assetId: 'asset_sp_one_12345678', pageSelection: 'all', copies: 1 },
    { assetId: 'asset_sp_two_12345678', pageSelection: 'all', copies: 1 },
  ],
  placements: [
    {
      assetId: 'asset_sp_one_12345678',
      pageNumber: 1,
      sourceCopyNumber: 1,
      sheetNumber: 1,
      side: 'front',
      xMm: 0,
      yMm: 0,
      widthMm: 90,
      heightMm: 60,
      rotationDegrees: 0,
    },
    {
      assetId: 'asset_sp_two_12345678',
      pageNumber: 1,
      sourceCopyNumber: 1,
      sheetNumber: 1,
      side: 'front',
      xMm: 100,
      yMm: 0,
      widthMm: 90,
      heightMm: 60,
      rotationDegrees: 0,
    },
  ],
};
const cfgs: DocumentPrintConfig[] = layout.sources.map((s) => ({
  assetId: s.assetId,
  paperSize: 'A4',
  colorMode: 'black_and_white',
  sides: 'single_sided',
  orientation: 'portrait',
  scaling: 'fit_to_page',
  pageSelection: 'all',
  copies: 1,
}));

describe('Smart Paper quote compatibility guard', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetHooks();
  });
  afterEach(() => {
    resetHooks();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('accepts compatible quotes, blocks incompatible fallback quotes in OrderSummaryCard, and preserves normal printing', async () => {
    const hash = 'a'.repeat(64);
    const urls: string[] = [];
    let mode: 'compat' | 'incompat' | 'normal' = 'compat';
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      urls.push(String(input));
      if (mode === 'compat') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            items: [
              {
                ...cfgs[0],
                filename: 'Smart Paper Layout — Copy 1 — Group 1.pdf',
                documentPageCount: 1,
                selectedPagesCount: 1,
                sheetsCount: 1,
                unitPriceMinor: 200,
                subtotalMinor: 200,
                smartPaperLayoutHash: hash,
              },
            ],
            totalSheets: 1,
            totalAmountMinor: 200,
            currency: 'INR',
            calculatedAt: new Date().toISOString(),
            smartPaperLayout: { layout, layoutHash: hash },
          }),
        } as Response;
      }
      const now = new Date().toISOString();
      const base = {
        items: cfgs.map((c, idx) => ({
          ...c,
          filename: `img-${idx + 1}.png`,
          documentPageCount: 1,
          selectedPagesCount: 1,
          sheetsCount: 1,
          unitPriceMinor: 200,
          subtotalMinor: 200,
        })),
        totalSheets: 2,
        totalAmountMinor: 400,
        currency: 'INR' as const,
      };
      return {
        ok: true,
        status: 200,
        json: async () =>
          String(input).includes('/orders')
            ? {
                ...base,
                orderId: 'ord_1234567890abcdef',
                orderNumber: 'SP-101',
                studioId: 'std_naimisha_001',
                sessionId: 'sess_1234567890abcdef',
                idempotencyKey: 'idem_unconfirmed_12345',
                status: 'submitted',
                createdAt: now,
                updatedAt: now,
              }
            : { ...base, calculatedAt: now },
      } as Response;
    }) as unknown as typeof fetch;

    let activeLayout: SmartPaperLayout | undefined = layout;
    let vnode: ReturnType<typeof OrderSummaryCard> = null;
    const render = () => {
      hookRuntime.cursor = 0;
      vnode = OrderSummaryCard({
        slug: 'naimisha-xerox',
        sessionId: 'sess_1234567890abcdef',
        token: 'tok_123',
        configs: cfgs,
        smartPaperLayout: activeLayout,
        onOrderSubmitted: vi.fn(),
      });
      flushEffects();
    };
    hookRuntime.onUpdate = render;

    // 1. Compatible quote -> checkout enabled with 1 sheet
    render();
    await tick(250);
    expect(vnode!.props.children[4].props.quote.totalSheets).toBe(1);

    // 2. Layout changes -> previous quote immediately invalidated (stale quote cannot authorize checkout)
    mode = 'incompat';
    activeLayout = {
      ...layout,
      placements: [{ ...layout.placements[0]!, xMm: 2 }, layout.placements[1]!],
    };
    render();
    expect(vnode!.props.children[4].props.quote).toBeNull();

    // 3. Incompatible backend response (omits smartPaperLayout, quotes 2 sheets) -> shows exact error & blocks checkout
    await tick(250);
    expect(vnode!.props.children[1].props.children).toBe(
      'Unable to confirm your print layout. Please try again.'
    );
    expect(vnode!.props.children[4].props.quote).toBeNull();
    await vnode!.props.children[4].props.onSubmit('cash');
    expect(urls.some((u) => u.includes('/orders'))).toBe(false);

    // 4. Normal printing without smartPaperLayout still succeeds normally
    mode = 'normal';
    const normalQuote = await requestPrintQuote('naimisha-xerox', 'sess_123', 'tok_1', cfgs);
    expect(normalQuote.totalSheets).toBe(2);
    await expect(
      submitPrintOrder('naimisha-xerox', 'sess_123', 'tok_1', {
        idempotencyKey: 'idem_unconfirmed_12345',
        items: cfgs,
        smartPaperLayout: layout,
      })
    ).rejects.toMatchObject({ message: 'Unable to confirm your print layout. Please try again.' });
  });
});
