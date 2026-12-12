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
