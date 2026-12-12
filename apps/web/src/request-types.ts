export type RequestKey = readonly (string | number)[];
export type Listener = () => void;
export type Loader<T> = (signal: AbortSignal) => Promise<T>;
type Timer = ReturnType<typeof setTimeout>;

export interface RequestPolicy<T = unknown> {
  staleMs?: number;
  retainMs?: number;
  pollMs?: number | ((data: T | undefined) => number | undefined);
}

export interface RequestSnapshot<T> {
  data?: T;
  error?: unknown;
  fetching: boolean;
}

export interface Entry<T> {
  key: RequestKey;
  snapshot: RequestSnapshot<T>;
  subscribers: Map<Listener, RequestPolicy<T>>;
  loader: Loader<T>;
  updatedAt: number;
  settledAt: number;
  dirty: boolean;
  revision: number;
  active?: { controller: AbortController; promise: Promise<T>; revision: number };
  refresh?: Timer;
  eviction?: Timer;
  poll?: Timer;
}
