import type { RequestKey } from './request-types';

export function matches(key: RequestKey, prefix: RequestKey) {
  return prefix.every((part, index) => key[index] === part);
}

export function documentIfAvailable() {
  return typeof document === 'undefined' ? undefined : document;
}

export function visible() {
  return documentIfAvailable()?.visibilityState !== 'hidden';
}
