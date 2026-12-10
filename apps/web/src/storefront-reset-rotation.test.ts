import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const hookRuntime = {
  slots: [] as unknown[],
  cursor: 0,
  pendingEffects: [] as Array<{ idx: number; run: () => void | (() => void) }>,
  cleanups: new Map<number, () => void>(),
  onUpdate: () => {},
};

function resetHooks() {
  for (const cleanup of hookRuntime.cleanups.values()) cleanup();
  hookRuntime.slots = [];
  hookRuntime.cursor = 0;
  hookRuntime.pendingEffects = [];
  hookRuntime.cleanups.clear();
  hookRuntime.onUpdate = () => {};
}

function flushEffects() {
  for (const eff of hookRuntime.pendingEffects.splice(0)) {
    hookRuntime.cleanups.get(eff.idx)?.();
    const cleanup = eff.run();
    if (typeof cleanup === 'function') hookRuntime.cleanups.set(eff.idx, cleanup);
  }
}

function depsChanged(prev?: unknown[], next?: unknown[]) {
  return (
    !prev || !next || prev.length !== next.length || next.some((v, i) => !Object.is(v, prev[i]))
  );
}

vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  return {
    ...actual,
    default: actual,
    useState: (init: unknown) => {
      const idx = hookRuntime.cursor++;
      if (!(idx in hookRuntime.slots)) {
        hookRuntime.slots[idx] = typeof init === 'function' ? (init as () => unknown)() : init;
      }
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
    useRef: (init: unknown) => {
      const idx = hookRuntime.cursor++;
      if (!(idx in hookRuntime.slots)) hookRuntime.slots[idx] = { current: init };
      return hookRuntime.slots[idx];
    },
    useCallback: (fn: unknown) => (hookRuntime.cursor++, fn),
    useMemo: (factory: () => unknown, deps: unknown[]) => {
      const idx = hookRuntime.cursor++;
      const prev = hookRuntime.slots[idx] as { val: unknown; deps: unknown[] } | undefined;
      if (!prev || depsChanged(prev.deps, deps)) hookRuntime.slots[idx] = { val: factory(), deps };
      return (hookRuntime.slots[idx] as { val: unknown }).val;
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

import { useStorefrontDocuments } from '../app/s/[slug]/use-storefront-documents.js';

async function flushAsync() {
  for (let i = 0; i < 8; i++) await Promise.resolve();
}

describe('Storefront Print Another Document Reset & Session Rotation', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    resetHooks();
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:mock');
    globalThis.URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    resetHooks();
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('clears prior items on resetDocuments and does not re-fetch order 1 assets after session rotation', async () => {
    const requestedUrls: string[] = [];
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      requestedUrls.push(url);
      if (url.includes('/sess_one_1234567890/assets')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            assets: [
              {
                assetId: 'asset_order_1_doc_1234',
                studioId: 'studio_alpha_1',
                sessionId: 'sess_one_1234567890',
                originalFilename: 'order1.pdf',
                mimeType: 'application/pdf',
                fileSizeBytes: 120,
                pageCount: 1,
                storageKey: 'studios/studio_alpha_1/sess_one_1234567890/order1.pdf',
                createdAt: new Date().toISOString(),
              },
            ],
            totalCount: 1,
          }),
        } as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ assets: [], totalCount: 0 }),
      } as Response;
    }) as unknown as typeof fetch;

    let sessionId = 'sess_one_1234567890';
    let token = 'tok_one';
    let isNew = false;
    let latest!: ReturnType<typeof useStorefrontDocuments>;
    const render = () => {
      hookRuntime.cursor = 0;
      latest = useStorefrontDocuments('alpha-shop', sessionId, token, isNew, false);
      flushEffects();
    };
    hookRuntime.onUpdate = render;
    render();
    await flushAsync();
    expect(latest.docs.map((d) => d.filename)).toEqual(['order1.pdf']);

    // User resets order and rotates session for Order 2
    latest.resetDocuments();
    sessionId = 'sess_two_1234567890';
    token = 'tok_two';
    isNew = true;
    render();
    await flushAsync();

    expect(latest.docs).toEqual([]);
    expect(latest.activeConfigs).toEqual([]);
    expect(requestedUrls.some((u) => u.includes('/sess_two_1234567890/assets'))).toBe(false);
  });
});
