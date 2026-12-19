import type { Entry, RequestKey } from './request-types';

export function matches(key: RequestKey, prefix: RequestKey) {
  return prefix.every((part, index) => key[index] === part);
}

export function documentIfAvailable() {
  return typeof document === 'undefined' ? undefined : document;
}

export function visible() {
  return documentIfAvailable()?.visibilityState !== 'hidden';
}

let authGeneration = 0;
let authenticatedRequestsEnabled = true;

export function requestIsCurrent(key: RequestKey) {
  return key[0] !== 'authenticated' || (authenticatedRequestsEnabled && key[1] === authGeneration);
}

export function authenticatedRequestKey(surface: 'operator' | 'admin', ...parts: RequestKey) {
  return ['authenticated', authGeneration, surface, ...parts] as const;
}
export function advanceAuthenticatedRequestScope(enabled: boolean) {
  authenticatedRequestsEnabled = enabled;
  authGeneration += 1;
}

export function isAuthenticatedRequestEnabled() {
  return authenticatedRequestsEnabled;
}

export function isSessionExpiredError(error: unknown): boolean {
  return Boolean(
    error &&
      typeof error === 'object' &&
      'statusCode' in error &&
      (error as { statusCode?: unknown }).statusCode === 401
  );
}

export function pollInterval<T>(entry: Entry<T>) {
  if (isSessionExpiredError(entry.snapshot.error)) return Infinity;
  return Math.min(
    ...Array.from(
      entry.subscribers.values(),
      ({ pollMs }) =>
        (typeof pollMs === 'function' ? pollMs(entry.snapshot.data) : pollMs) || Infinity
    )
  );
}
