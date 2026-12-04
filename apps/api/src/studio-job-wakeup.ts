import { AGENT_PENDING_JOBS_MAX_WAIT_MS } from '@snapprint/contracts';

export type WakeupOutcome = 'notified' | 'timeout' | 'closed';

interface Waiter {
  resolve: (outcome: WakeupOutcome) => void;
}

const studioWaiters = new Map<string, Set<Waiter>>();
const studioGenerations = new Map<string, number>();

export function getStudioWakeupGeneration(studioId: string): number {
  return studioGenerations.get(studioId) ?? 0;
}

export function notifyStudioPendingJobs(studioId: string): void {
  studioGenerations.set(studioId, (studioGenerations.get(studioId) ?? 0) + 1);
  const waiters = studioWaiters.get(studioId);
  if (!waiters || waiters.size === 0) return;
  studioWaiters.delete(studioId);
  for (const waiter of waiters) {
    waiter.resolve('notified');
  }
}

export function closeAllJobWaiters(): void {
  for (const waiters of studioWaiters.values()) {
    for (const waiter of waiters) {
      waiter.resolve('closed');
    }
  }
  studioWaiters.clear();
}

export function waitForStudioPendingJobs(
  studioId: string,
  timeoutMs: number,
  sinceGeneration: number,
  signal?: { onClose?: (cb: () => void) => void; isClosed?: () => boolean }
): Promise<WakeupOutcome> {
  const clampedMs = Math.min(Math.max(0, Math.floor(timeoutMs)), AGENT_PENDING_JOBS_MAX_WAIT_MS);
  if (clampedMs === 0) return Promise.resolve('timeout');
  if (getStudioWakeupGeneration(studioId) !== sinceGeneration) {
    return Promise.resolve('notified');
  }
  if (signal?.isClosed?.()) {
    return Promise.resolve('closed');
  }

  return new Promise<WakeupOutcome>((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const waiter: Waiter = {
      resolve: (outcome) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        const set = studioWaiters.get(studioId);
        if (set) {
          set.delete(waiter);
          if (set.size === 0) studioWaiters.delete(studioId);
        }
        resolve(outcome);
      },
    };

    let waiters = studioWaiters.get(studioId);
    if (!waiters) {
      waiters = new Set();
      studioWaiters.set(studioId, waiters);
    }
    waiters.add(waiter);

    timer = setTimeout(() => waiter.resolve('timeout'), clampedMs);
    signal?.onClose?.(() => waiter.resolve('closed'));
  });
}
