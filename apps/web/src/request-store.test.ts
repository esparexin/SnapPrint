import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  authenticatedRequestKey,
  browserRequests,
  RequestStore,
  resetAuthenticatedRequests,
} from './request-store';
import { invalidateStudioEvent, operatorRequestKey } from './operator-requests';
import { fetchOperatorOrderQueue } from './order-client';
import { fetchStudioPrintJobs } from './print-queue-client';

describe('Scoped browser requests', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    resetAuthenticatedRequests();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('shares concurrent reads and reuses a fresh result on navigation back', async () => {
    const store = new RequestStore();
    const key = ['scope', 'orders', 'open', 1];
    const load = vi.fn(async () => ['order']);
    const subscription = store.subscribe(key, load, { staleMs: 5_000 }, vi.fn());
    await Promise.all([store.read(key, load), store.read(key, load)]);
    subscription();
    const returned = store.subscribe(key, load, { staleMs: 5_000 }, vi.fn());
    await vi.advanceTimersByTimeAsync(0);
    expect(load).toHaveBeenCalledTimes(1);
    expect(store.snapshot(key).data).toEqual(['order']);
    returned();
    store.clear([]);
  });

  it('discards a response invalidated by a mutation while the request was in flight', async () => {
    const store = new RequestStore();
    const key = ['scope', 'orders', 'open', 1];
    let finish!: (value: string) => void;
    const load = vi
      .fn<() => Promise<string>>()
      .mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)))
      .mockResolvedValue('after-mutation');
    const unsubscribe = store.subscribe(key, load, {}, vi.fn());
    await vi.advanceTimersByTimeAsync(0);
    store.invalidate(key);
    finish('before-mutation');
    await vi.advanceTimersByTimeAsync(0);
    expect(store.snapshot(key).data).toBeUndefined();
    await vi.advanceTimersByTimeAsync(200);
    expect(load).toHaveBeenCalledTimes(2);
    expect(store.snapshot(key).data).toBe('after-mutation');
    unsubscribe();
    store.clear([]);
  });

  it('makes existing readers, new readers and manual refresh share the post-invalidation result', async () => {
    const store = new RequestStore();
    const key = ['scope', 'orders', 'open'];
    let finish!: (value: string) => void;
    const load = vi
      .fn<() => Promise<string>>()
      .mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)))
      .mockResolvedValue('fresh');
    const existing = store.read(key, load);
    await vi.advanceTimersByTimeAsync(0);
    store.invalidate(key);
    const next = store.read(key, load);
    const manual = store.read(key, load, {}, true);
    finish('obsolete');
    await expect(Promise.all([existing, next, manual])).resolves.toEqual([
      'fresh',
      'fresh',
      'fresh',
    ]);
    expect(load).toHaveBeenCalledTimes(2);
    store.clear([]);
  });

  it('rechecks a cache hit invalidated before its read settles', async () => {
    const store = new RequestStore();
    const key = ['scope', 'orders', 'open'];
    const load = vi.fn(async () => 'fresh');
    store.prime(key, load, 'cached');
    const reading = store.read(key, load, { staleMs: 30_000 });
    store.invalidate(key);
    await expect(reading).resolves.toBe('fresh');
    expect(load).toHaveBeenCalledTimes(1);
    store.clear([]);
  });

  it('discards an obsolete error and retries in the current revision', async () => {
    const store = new RequestStore();
    const key = ['scope', 'orders', 'open'];
    let fail!: (error: Error) => void;
    const load = vi
      .fn<() => Promise<string>>()
      .mockImplementationOnce(() => new Promise((_, reject) => (fail = reject)))
      .mockResolvedValue('fresh');
    const existing = store.read(key, load);
    const result = expect(existing).resolves.toBe('fresh');
    await vi.advanceTimersByTimeAsync(0);
    store.invalidate(key);
    fail(new Error('obsolete failure'));
    await result;
    expect(load).toHaveBeenCalledTimes(2);
    store.clear([]);
  });

  it('aborts abandoned filter requests and retains only the current filter result', async () => {
    const store = new RequestStore();
    let oldSignal!: AbortSignal;
    const loadOld = vi.fn((signal: AbortSignal) => {
      oldSignal = signal;
      return new Promise<string>(() => {});
    });
    const oldKey = ['scope', 'jobs', 'active'];
    const newKey = ['scope', 'jobs', 'failed'];
    const unsubscribe = store.subscribe(oldKey, loadOld, {}, vi.fn());
    await vi.advanceTimersByTimeAsync(0);
    unsubscribe();
    const newLoad = vi.fn(async () => 'failed jobs');
    const leave = store.subscribe(newKey, newLoad, {}, vi.fn());
    await vi.advanceTimersByTimeAsync(0);
    expect(oldSignal.aborted).toBe(true);
    expect(newLoad).toHaveBeenCalledTimes(1);
    expect(store.snapshot(newKey).data).toBe('failed jobs');
    leave();
    store.clear([]);
  });

  it('uses a submitted snapshot, polls at the configured cadence, and stops when terminal', async () => {
    const store = new RequestStore();
    const key = ['customer', 'session', 'order'];
    const load = vi
      .fn<() => Promise<string>>()
      .mockResolvedValueOnce('paid')
      .mockResolvedValueOnce('completed');
    store.prime(key, load, 'submitted');
    const leave = store.subscribe(
      key,
      load,
      {
        staleMs: 10_000,
        pollMs: (status) =>
          status === 'completed' ? undefined : status === 'paid' ? 4_000 : 10_000,
      },
      vi.fn()
    );
    await vi.advanceTimersByTimeAsync(9_999);
    expect(load).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(store.snapshot(key).data).toBe('paid');
    await vi.advanceTimersByTimeAsync(4_000);
    expect(store.snapshot(key).data).toBe('completed');
    await vi.advanceTimersByTimeAsync(40_000);
    expect(load).toHaveBeenCalledTimes(2);
    leave();
    store.clear([]);
  });

  it('aborts on logout and rejects obsolete authenticated keys', async () => {
    const previousKey = authenticatedRequestKey('operator', 'studio', 'orders');
    let complete!: (value: string) => void;
    const oldRead = browserRequests.read(
      previousKey,
      () => new Promise<string>((resolve) => (complete = resolve))
    );
    const rejected = expect(oldRead).rejects.toMatchObject({ name: 'AbortError' });
    await vi.advanceTimersByTimeAsync(0);
    resetAuthenticatedRequests(false);
    complete('private order');
    await rejected;
    resetAuthenticatedRequests();
    await expect(
      browserRequests.read(previousKey, async () => 'wrong session')
    ).rejects.toMatchObject({ name: 'AbortError' });
    const nextKey = authenticatedRequestKey('operator', 'studio', 'orders');
    expect(browserRequests.snapshot(nextKey).data).toBeUndefined();
    await expect(browserRequests.read(nextKey, async () => 'new session')).resolves.toBe(
      'new session'
    );
  });

  it('drops a cached document before rechecking access on an order change', async () => {
    vi.useFakeTimers();
    const studio = 'std_scope';
    const key = operatorRequestKey(studio, 'preview', 'order', 'asset');
    const read = vi
      .fn<() => Promise<string>>()
      .mockResolvedValueOnce('private document')
      .mockRejectedValueOnce(new Error('Access revoked'));
    const leave = browserRequests.subscribe(key, read, { retainMs: 0 }, vi.fn());
    await vi.advanceTimersByTimeAsync(0);
    expect(browserRequests.snapshot(key).data).toBe('private document');
    invalidateStudioEvent(studio, 'order.status_changed', 'order');
    expect(browserRequests.snapshot(key).data).toBeUndefined();
    await vi.advanceTimersByTimeAsync(200);
    expect(read).toHaveBeenCalledTimes(2);
    expect(browserRequests.snapshot(key).error).toEqual(new Error('Access revoked'));
    expect(browserRequests.snapshot(key).data).toBeUndefined();
    leave();
  });

  it('coalesces an SSE burst into one GET for each affected active query', async () => {
    const fetchMock = vi.fn(async (url: string | Request | URL) =>
      Response.json(
        String(url).includes('/jobs')
          ? { jobs: [], totalCount: 0, limit: 25, skip: 0 }
          : { orders: [], totalCount: 0 }
      )
    );
    vi.stubGlobal('fetch', fetchMock);
    const studio = 'std_scope';
    const orders = browserRequests.subscribe(
      operatorRequestKey(studio, 'orders', 'open', 20, 0),
      (signal) => fetchOperatorOrderQueue(studio, 'open', { limit: 20, skip: 0 }, signal),
      {},
      vi.fn()
    );
    const jobs = browserRequests.subscribe(
      operatorRequestKey(studio, 'jobs', 'active', 25, 0),
      (signal) =>
        fetchStudioPrintJobs(studio, { status: 'active', limit: 25, skip: 0 }, fetch, signal),
      {},
      vi.fn()
    );
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    invalidateStudioEvent(studio, 'order.status_changed');
    invalidateStudioEvent(studio, 'print_job.updated');
    invalidateStudioEvent('std_other', 'order.payment_paid');
    await vi.advanceTimersByTimeAsync(200);
    expect(fetchMock.mock.calls.map(([url]) => new URL(String(url)).pathname)).toEqual([
      '/studios/std_scope/orders',
      '/studios/std_scope/jobs',
      '/studios/std_scope/orders',
      '/studios/std_scope/jobs',
    ]);
    orders();
    jobs();
  });
});
