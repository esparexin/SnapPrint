import { UserMembership } from '@snapprint/contracts';

export interface OperatorSessionPolicy {
  readonly roleTier: 'studio_operator' | 'platform_admin';
  readonly idleTimeoutHours: number;
  readonly maxAbsoluteLifetimeHours: number;
}

export const OPERATOR_SESSION_RENEWAL_THRESHOLD_HOURS = 6;
const HOUR_MS = 3600 * 1000;

export const STUDIO_OPERATOR_SESSION_POLICY: OperatorSessionPolicy = {
  roleTier: 'studio_operator',
  idleTimeoutHours: 30 * 24,
  maxAbsoluteLifetimeHours: 90 * 24,
};

export const PLATFORM_ADMIN_SESSION_POLICY: OperatorSessionPolicy = {
  roleTier: 'platform_admin',
  idleTimeoutHours: 24,
  maxAbsoluteLifetimeHours: 7 * 24,
};

export function resolveOperatorSessionPolicy(
  memberships: readonly Pick<UserMembership, 'role' | 'status'>[] = []
): OperatorSessionPolicy {
  const isAdmin = memberships.some((m) => m.role === 'platform_admin' && m.status === 'active');
  return isAdmin ? PLATFORM_ADMIN_SESSION_POLICY : STUDIO_OPERATOR_SESSION_POLICY;
}

export function calculateInitialOperatorSessionExpiries(
  createdAt: Date,
  policy: OperatorSessionPolicy
): { expiresAt: Date; absoluteExpiresAt: Date } {
  const baseMs = createdAt.getTime();
  return {
    expiresAt: new Date(baseMs + policy.idleTimeoutHours * HOUR_MS),
    absoluteExpiresAt: new Date(baseMs + policy.maxAbsoluteLifetimeHours * HOUR_MS),
  };
}

export interface EvaluableOperatorSession {
  status: string;
  createdAt: string | Date;
  expiresAt: string | Date;
  absoluteExpiresAt?: string | Date;
  lastActiveAt: string | Date;
}

export interface OperatorSessionEvaluation {
  valid: boolean;
  effectiveAbsoluteExpiresAt: Date;
  effectiveIdleExpiresAt: Date;
  needsClamp: boolean;
  thresholdElapsed: boolean;
  shouldRenew: boolean;
  nextExpiresAt: Date;
}

const toMs = (val: string | Date): number =>
  val instanceof Date ? val.getTime() : new Date(val).getTime();

export function evaluateOperatorSessionState(
  session: EvaluableOperatorSession,
  policy: OperatorSessionPolicy,
  now: Date = new Date()
): OperatorSessionEvaluation {
  const nowMs = now.getTime();
  const createdMs = toMs(session.createdAt);
  const expiresMs = toMs(session.expiresAt);
  const lastActiveMs = toMs(session.lastActiveAt);
  const storedAbsMs = session.absoluteExpiresAt ? toMs(session.absoluteExpiresAt) : expiresMs;

  const roleMaxAbsMs = createdMs + policy.maxAbsoluteLifetimeHours * HOUR_MS;
  const effectiveAbsMs = Math.min(storedAbsMs, roleMaxAbsMs);
  const roleMaxIdleMs = lastActiveMs + policy.idleTimeoutHours * HOUR_MS;
  const effectiveIdleMs = Math.min(expiresMs, roleMaxIdleMs);

  const invalidResult = (valid: boolean): OperatorSessionEvaluation => ({
    valid,
    effectiveAbsoluteExpiresAt: new Date(effectiveAbsMs),
    effectiveIdleExpiresAt: new Date(effectiveIdleMs),
    needsClamp: false,
    thresholdElapsed: false,
    shouldRenew: false,
    nextExpiresAt: new Date(effectiveIdleMs),
  });

  if (
    session.status !== 'active' ||
    Number.isNaN(createdMs) ||
    Number.isNaN(expiresMs) ||
    Number.isNaN(lastActiveMs) ||
    Number.isNaN(effectiveAbsMs) ||
    nowMs >= effectiveAbsMs ||
    nowMs >= effectiveIdleMs
  ) {
    return invalidResult(false);
  }

  const needsClamp =
    (session.absoluteExpiresAt !== undefined && storedAbsMs > effectiveAbsMs) ||
    expiresMs > effectiveIdleMs;
  const thresholdMs = OPERATOR_SESSION_RENEWAL_THRESHOLD_HOURS * HOUR_MS;
  const thresholdElapsed = nowMs - lastActiveMs >= thresholdMs;
  const nextExpiresMs = Math.min(nowMs + policy.idleTimeoutHours * HOUR_MS, effectiveAbsMs);
  const shouldRenew = thresholdElapsed && nextExpiresMs > expiresMs;

  return {
    valid: true,
    effectiveAbsoluteExpiresAt: new Date(effectiveAbsMs),
    effectiveIdleExpiresAt: new Date(effectiveIdleMs),
    needsClamp,
    thresholdElapsed,
    shouldRenew,
    nextExpiresAt: new Date(nextExpiresMs),
  };
}

const PASSIVE_OR_POLLED_GET_RE =
  /^\/studios\/[^/]+(?:\/(?:events|metrics|orders|print-jobs|printers|devices|paper-sizes))?$/;

export function isMeaningfulOperatorActivity(method: string, url: string): boolean {
  const upperMethod = method.toUpperCase();
  const path = (url.split('?')[0] ?? url).replace(/\/+$/, '') || '/';

  if (upperMethod === 'HEAD' || upperMethod === 'OPTIONS') return false;
  if (
    upperMethod === 'POST' ||
    upperMethod === 'PUT' ||
    upperMethod === 'PATCH' ||
    upperMethod === 'DELETE'
  ) {
    return (
      path !== '/auth/logout' &&
      path !== '/auth/profile/close-account' &&
      path !== '/auth/profile/email-change/confirm'
    );
  }
  if (upperMethod === 'GET') {
    return !PASSIVE_OR_POLLED_GET_RE.test(path);
  }
  return false;
}
