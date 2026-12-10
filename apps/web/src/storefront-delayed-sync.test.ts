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

function createDeferred<T>() {
  let resolve!: (val: T) => void;
  const promise = new Promise<T>((res) => (resolve = res));
  return { promise, resolve };
}

async function flushAsync() {
  for (let i = 0; i < 8; i++) await Promise.resolve();
}

describe('Storefront Delayed Sync & Epoch Guard', () => {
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

  it('discards delayed /assets response from previous session after rotation', async () => {
    const delayedAssetsRes = createDeferred<Response>();
    let capturedSignal: AbortSignal | undefined;

    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/sess_stale_1/assets')) {
        capturedSignal = init?.signal ?? undefined;
        return delayedAssetsRes.promise;
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ assets: [], totalCount: 0 }),
      } as Response;
    }) as unknown as typeof fetch;

    let sessionId = 'sess_stale_1';
    let token = 'tok_1';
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
    expect(capturedSignal?.aborted).toBe(false);

    // Rotate away before delayed response lands
    sessionId = 'sess_fresh_2';
    token = 'tok_2';
    isNew = true;
    render();
    expect(capturedSignal?.aborted).toBe(true);

    // Even if underlying promise still resolves late, stale items are ignored
    delayedAssetsRes.resolve({
      ok: true,
      status: 200,
      json: async () => ({
        assets: [
          {
            assetId: 'asset_stale_leak_1234',
            studioId: 'std_1',
            sessionId: 'sess_stale_1',
            originalFilename: 'stale-leak.pdf',
            mimeType: 'application/pdf',
            fileSizeBytes: 100,
            pageCount: 1,
            storageKey: 'studios/std_1/sess_stale_1/stale.pdf',
            createdAt: new Date().toISOString(),
          },
        ],
        totalCount: 1,
      }),
    } as Response);
    await flushAsync();

    expect(latest.docs).toEqual([]);
    expect(latest.items).toEqual([]);
  });
});
