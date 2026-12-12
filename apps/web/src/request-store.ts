import {
  advanceAuthenticatedRequestScope,
  documentIfAvailable,
  matches,
  pollInterval,
  requestIsCurrent,
  visible,
} from './request-environment';
export { authenticatedRequestKey, isAuthenticatedRequestEnabled } from './request-environment';
import type {
  Entry,
  Listener,
  Loader,
  RequestKey,
  RequestPolicy,
  RequestSnapshot,
} from './request-types';
export type { RequestKey, RequestPolicy, RequestSnapshot } from './request-types';

const EMPTY = { fetching: false };
const BURST_MS = 100;
const DEFAULT_RETENTION_MS = 30_000;
export class RequestStore {
  private entries = new Map<string, Entry<unknown>>();
  snapshot<T>(key: RequestKey): RequestSnapshot<T> {
    return this.find<T>(key)?.snapshot ?? EMPTY;
  }
  subscribe<T>(key: RequestKey, loader: Loader<T>, policy: RequestPolicy<T>, listener: Listener) {
    if (!requestIsCurrent(key)) return () => {};
    const entry = this.entry(key, loader);
    clearTimeout(entry.eviction);
    entry.subscribers.set(listener, policy);
    if (entry.subscribers.size === 1) {
      documentIfAvailable()?.addEventListener('visibilitychange', this.onVisibility);
    }
    if (visible() && this.stale(entry, policy.staleMs)) this.background(entry);
    this.schedulePoll(entry);
    return () => {
      entry.subscribers.delete(listener);
      this.schedulePoll(entry);
      if (!entry.subscribers.size) {
        if (![...this.entries.values()].some((item) => item.subscribers.size)) {
          documentIfAvailable()?.removeEventListener('visibilitychange', this.onVisibility);
        }
        if (entry.active || policy.retainMs === 0) {
          entry.eviction = setTimeout(() => {
            entry.active?.controller.abort();
            entry.active = undefined;
            entry.snapshot = { ...entry.snapshot, fetching: false };
            if (policy.retainMs === 0) this.remove(entry);
            else this.retain(entry, policy.retainMs);
          }, 0);
        } else {
          this.retain(entry, policy.retainMs);
        }
      }
    };
  }
  read<T>(
    key: RequestKey,
    loader: Loader<T>,
    policy: RequestPolicy<T> = {},
    force = false
  ): Promise<T> {
    if (!requestIsCurrent(key))
      return Promise.reject(new DOMException('Session changed', 'AbortError'));
    const entry = this.entry(key, loader);
    const pending = this.readCurrent(entry, policy.staleMs, force);
    if (!entry.subscribers.size) {
      const retain = () => {
        if (!entry.subscribers.size && !entry.active) this.retain(entry, policy.retainMs);
      };
      void pending.then(retain, retain);
    }
    return pending;
  }
  invalidate(prefix: RequestKey, discardData = false) {
    for (const entry of this.entries.values()) {
      if (!matches(entry.key, prefix)) continue;
      entry.revision += 1;
      entry.dirty = true;
      if (discardData && entry.snapshot.data !== undefined) {
        this.publish(entry, { fetching: entry.snapshot.fetching });
      }
      this.scheduleRefresh(entry);
    }
  }
  prime<T>(key: RequestKey, loader: Loader<T>, data: T) {
    const entry = this.entry(key, loader);
    if (entry.active || entry.snapshot.data !== undefined) return;
    entry.settledAt = entry.updatedAt = Date.now();
    entry.dirty = false;
    this.publish(entry, { data, fetching: false });
    if (!entry.subscribers.size) this.retain(entry);
  }
  update<T>(key: RequestKey, update: (current: T) => T) {
    const entry = this.find<T>(key);
    if (entry?.snapshot.data !== undefined) {
      this.publish(entry, { ...entry.snapshot, data: update(entry.snapshot.data) });
    }
  }
  clear(prefix: RequestKey) {
    for (const entry of this.entries.values()) {
      if (matches(entry.key, prefix)) {
        this.remove(entry);
        for (const listener of entry.subscribers.keys()) listener();
      }
    }
    if (![...this.entries.values()].some((entry) => entry.subscribers.size)) {
      documentIfAvailable()?.removeEventListener('visibilitychange', this.onVisibility);
    }
  }
  private find<T>(key: RequestKey) {
    return this.entries.get(JSON.stringify(key)) as Entry<T> | undefined;
  }
  private entry<T>(key: RequestKey, loader: Loader<T>): Entry<T> {
    const existing = this.find<T>(key);
    if (existing) {
      existing.loader = loader;
      return existing;
    }
    const entry: Entry<T> = {
      key,
      loader,
      snapshot: EMPTY,
      subscribers: new Map(),
      updatedAt: -Infinity,
      settledAt: -Infinity,
      dirty: true,
      revision: 0,
    };
    this.entries.set(JSON.stringify(key), entry as Entry<unknown>);
    return entry;
  }
  private stale<T>(entry: Entry<T>, staleMs = 0) {
    return entry.dirty || Date.now() - entry.updatedAt >= staleMs;
  }
  private publish<T>(entry: Entry<T>, snapshot: RequestSnapshot<T>) {
    entry.snapshot = snapshot;
    for (const listener of entry.subscribers.keys()) listener();
  }
  private async readCurrent<T>(entry: Entry<T>, staleMs: number | undefined, force: boolean) {
    while (this.find(entry.key) === entry) {
      const request =
        entry.active ?? (force || this.stale(entry, staleMs) ? this.start(entry) : undefined);
      const revision = request?.revision ?? entry.revision;
      const outcome = await (request?.promise ?? Promise.resolve(entry.snapshot.data as T)).then(
        (data) => ({ data }),
        (error: unknown) => ({ error })
      );
      request?.controller.signal.throwIfAborted();
      if (this.find(entry.key) !== entry) break;
      if (revision !== entry.revision) continue;
      if ('error' in outcome) throw outcome.error;
      return outcome.data;
    }
    throw new DOMException('Request scope ended', 'AbortError');
  }
  private start<T>(entry: Entry<T>) {
    clearTimeout(entry.eviction);
    clearTimeout(entry.refresh);
    clearTimeout(entry.poll);
    entry.refresh = undefined;
    entry.dirty = false;
    const controller = new AbortController();
    const load = entry.loader;
    const promise = Promise.resolve()
      .then(() => {
        controller.signal.throwIfAborted();
        return load(controller.signal);
      })
      .then((data) => {
        controller.signal.throwIfAborted();
        if (!entry.dirty) {
          entry.updatedAt = Date.now();
          this.publish(entry, { data, fetching: false });
        }
        return data;
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted && !entry.dirty) {
          this.publish(entry, { ...entry.snapshot, error, fetching: false });
        }
        throw error;
      })
      .finally(() => {
        if (entry.active?.controller !== controller) return;
        entry.active = undefined;
        entry.settledAt = Date.now();
        if (entry.dirty && entry.subscribers.size && visible()) {
          this.scheduleRefresh(entry);
        } else {
          if (entry.snapshot.fetching) this.publish(entry, { ...entry.snapshot, fetching: false });
          this.schedulePoll(entry);
        }
      });
    const request = { controller, promise, revision: entry.revision };
    entry.active = request;
    this.publish(entry, { ...entry.snapshot, error: undefined, fetching: true });
    return request;
  }
  private background<T>(entry: Entry<T>) {
    if (!entry.active) void this.start(entry).promise.catch(() => {});
  }
  private scheduleRefresh<T>(entry: Entry<T>) {
    if (entry.refresh || !entry.subscribers.size || !visible()) return;
    entry.refresh = setTimeout(() => {
      entry.refresh = undefined;
      if (entry.subscribers.size && visible()) this.background(entry);
    }, BURST_MS);
  }
  private schedulePoll<T>(entry: Entry<T>) {
    clearTimeout(entry.poll);
    const interval = pollInterval(entry);
    if (entry.active || !Number.isFinite(interval) || !visible()) return;
    entry.poll = setTimeout(
      () => this.background(entry),
      Math.max(0, entry.settledAt + interval - Date.now())
    );
  }
  private onVisibility = () => {
    for (const entry of this.entries.values()) {
      if (!entry.subscribers.size) continue;
      if (visible() && (entry.dirty || Date.now() - entry.settledAt >= pollInterval(entry))) {
        this.background(entry);
      }
      this.schedulePoll(entry);
    }
  };
  private retain<T>(entry: Entry<T>, ms = DEFAULT_RETENTION_MS) {
    if (this.find(entry.key) !== entry) return;
    clearTimeout(entry.eviction);
    entry.eviction = setTimeout(() => this.remove(entry), ms);
  }
  private remove<T>(entry: Entry<T>) {
    if (this.find(entry.key) !== entry) return;
    this.entries.delete(JSON.stringify(entry.key));
    entry.active?.controller.abort();
    entry.active = undefined;
    clearTimeout(entry.eviction);
    clearTimeout(entry.refresh);
    clearTimeout(entry.poll);
  }
}
export const browserRequests = new RequestStore();
export function resetAuthenticatedRequests(enabled = true) {
  advanceAuthenticatedRequestScope(enabled);
  browserRequests.clear(['authenticated']);
}
