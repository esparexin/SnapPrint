import { describe, expect, it } from 'vitest';
import {
  calculateInitialOperatorSessionExpiries,
  evaluateOperatorSessionState,
  isMeaningfulOperatorActivity,
  OPERATOR_SESSION_RENEWAL_THRESHOLD_HOURS,
  PLATFORM_ADMIN_SESSION_POLICY,
  resolveOperatorSessionPolicy,
  STUDIO_OPERATOR_SESSION_POLICY,
} from './operator-session-policy.js';

describe('Operator Session Policy (@snapprint/domain SSOT)', () => {
  it('assigns 30d idle / 90d max to studio owners & staff and 24h idle / 7d max to platform_admin', () => {
    const ownerPolicy = resolveOperatorSessionPolicy([{ role: 'studio_owner', status: 'active' }]);
    expect(ownerPolicy).toEqual(STUDIO_OPERATOR_SESSION_POLICY);
    expect(ownerPolicy.idleTimeoutHours).toBe(30 * 24);
    expect(ownerPolicy.maxAbsoluteLifetimeHours).toBe(90 * 24);

    const staffPolicy = resolveOperatorSessionPolicy([{ role: 'studio_staff', status: 'active' }]);
    expect(staffPolicy).toEqual(STUDIO_OPERATOR_SESSION_POLICY);

    const adminPolicy = resolveOperatorSessionPolicy([
      { role: 'studio_owner', status: 'active' },
      { role: 'platform_admin', status: 'active' },
    ]);
    expect(adminPolicy).toEqual(PLATFORM_ADMIN_SESSION_POLICY);
    expect(adminPolicy.idleTimeoutHours).toBe(24);
    expect(adminPolicy.maxAbsoluteLifetimeHours).toBe(7 * 24);

    // Suspended platform_admin membership must not grant admin tier or trigger false admin lock
    const suspendedAdminPolicy = resolveOperatorSessionPolicy([
      { role: 'platform_admin', status: 'suspended' },
      { role: 'studio_owner', status: 'active' },
    ]);
    expect(suspendedAdminPolicy).toEqual(STUDIO_OPERATOR_SESSION_POLICY);
  });

  it('throttles renewal at 6 hours and never extends beyond maxAbsoluteLifetimeHours', () => {
    const createdAt = new Date('2026-01-01T00:00:00.000Z');
    const initial = calculateInitialOperatorSessionExpiries(
      createdAt,
      STUDIO_OPERATOR_SESSION_POLICY
    );
    const session = {
      status: 'active',
      createdAt,
      expiresAt: initial.expiresAt,
      absoluteExpiresAt: initial.absoluteExpiresAt,
      lastActiveAt: createdAt,
    };

    // Before 6h threshold -> valid, shouldRenew = false
    const atFiveHours = new Date(createdAt.getTime() + 5 * 3600 * 1000);
    const earlyEval = evaluateOperatorSessionState(
      session,
      STUDIO_OPERATOR_SESSION_POLICY,
      atFiveHours
    );
    expect(earlyEval.valid).toBe(true);
    expect(earlyEval.thresholdElapsed).toBe(false);
    expect(earlyEval.shouldRenew).toBe(false);

    // At 6h threshold -> valid, shouldRenew = true
    const atSixHours = new Date(
      createdAt.getTime() + OPERATOR_SESSION_RENEWAL_THRESHOLD_HOURS * 3600 * 1000
    );
    const renewEval = evaluateOperatorSessionState(
      session,
      STUDIO_OPERATOR_SESSION_POLICY,
      atSixHours
    );
    expect(renewEval.valid).toBe(true);
    expect(renewEval.shouldRenew).toBe(true);
    expect(renewEval.nextExpiresAt.getTime()).toBe(atSixHours.getTime() + 30 * 86400 * 1000);

    // Near 90-day absolute cap -> clamps nextExpiresAt to absoluteExpiresAt
    const day85 = new Date(createdAt.getTime() + 85 * 86400 * 1000);
    const nearCapSession = {
      status: 'active',
      createdAt,
      expiresAt: new Date(day85.getTime() + 2 * 86400 * 1000),
      absoluteExpiresAt: initial.absoluteExpiresAt,
      lastActiveAt: new Date(day85.getTime() - 8 * 3600 * 1000),
    };
    const capEval = evaluateOperatorSessionState(
      nearCapSession,
      STUDIO_OPERATOR_SESSION_POLICY,
      day85
    );
    expect(capEval.valid).toBe(true);
    expect(capEval.shouldRenew).toBe(true);
    expect(capEval.nextExpiresAt.getTime()).toBe(initial.absoluteExpiresAt.getTime());

    // At or past 90d cap -> invalid
    expect(
      evaluateOperatorSessionState(
        nearCapSession,
        STUDIO_OPERATOR_SESSION_POLICY,
        initial.absoluteExpiresAt
      ).valid
    ).toBe(false);
  });

  it('enforces Platform Admin 24h idle & 7d absolute cap even with 6h renewal threshold', () => {
    const createdAt = new Date('2026-01-01T00:00:00.000Z');
    const initial = calculateInitialOperatorSessionExpiries(
      createdAt,
      PLATFORM_ADMIN_SESSION_POLICY
    );
    const session = {
      status: 'active',
      createdAt,
      expiresAt: initial.expiresAt,
      absoluteExpiresAt: initial.absoluteExpiresAt,
      lastActiveAt: createdAt,
    };

    // Active at +6h -> renews by +24h
    const t6h = new Date(createdAt.getTime() + 6 * 3600 * 1000);
    const eval6h = evaluateOperatorSessionState(session, PLATFORM_ADMIN_SESSION_POLICY, t6h);
    expect(eval6h.valid).toBe(true);
    expect(eval6h.shouldRenew).toBe(true);
    expect(eval6h.nextExpiresAt.getTime()).toBe(t6h.getTime() + 24 * 3600 * 1000);

    // Inactive for 24h -> invalid
    const t24h = new Date(createdAt.getTime() + 24 * 3600 * 1000);
    expect(evaluateOperatorSessionState(session, PLATFORM_ADMIN_SESSION_POLICY, t24h).valid).toBe(
      false
    );

    // Role promotion clamp: studio_owner session promoted to platform_admin clamps down cleanly
    const ownerSession = {
      status: 'active',
      createdAt,
      expiresAt: new Date(createdAt.getTime() + 30 * 86400 * 1000),
      absoluteExpiresAt: new Date(createdAt.getTime() + 90 * 86400 * 1000),
      lastActiveAt: createdAt,
    };
    const t2h = new Date(createdAt.getTime() + 2 * 3600 * 1000);
    const promotedEval = evaluateOperatorSessionState(
      ownerSession,
      PLATFORM_ADMIN_SESSION_POLICY,
      t2h
    );
    expect(promotedEval.valid).toBe(true);
    expect(promotedEval.needsClamp).toBe(true);
    expect(promotedEval.effectiveIdleExpiresAt.getTime()).toBe(
      createdAt.getTime() + 24 * 3600 * 1000
    );
    expect(promotedEval.effectiveAbsoluteExpiresAt.getTime()).toBe(
      createdAt.getTime() + 7 * 86400 * 1000
    );

    // Promoted user past 7d must immediately expire
    const t8d = new Date(createdAt.getTime() + 8 * 86400 * 1000);
    expect(
      evaluateOperatorSessionState(ownerSession, PLATFORM_ADMIN_SESSION_POLICY, t8d).valid
    ).toBe(false);
  });

  it('preserves legacy 24h sessions lacking absoluteExpiresAt without extending past original expiry', () => {
    const createdAt = new Date('2026-01-01T00:00:00.000Z');
    const legacyExpiresAt = new Date('2026-01-02T00:00:00.000Z');
    const legacySession = {
      status: 'active',
      createdAt,
      expiresAt: legacyExpiresAt,
      lastActiveAt: createdAt,
    };

    const t12h = new Date('2026-01-01T12:00:00.000Z');
    const evalRes = evaluateOperatorSessionState(
      legacySession,
      STUDIO_OPERATOR_SESSION_POLICY,
      t12h
    );
    expect(evalRes.valid).toBe(true);
    expect(evalRes.shouldRenew).toBe(false);
    expect(evalRes.effectiveAbsoluteExpiresAt.getTime()).toBe(legacyExpiresAt.getTime());
    expect(evalRes.nextExpiresAt.getTime()).toBe(legacyExpiresAt.getTime());
  });

  it('classifies meaningful operator activity vs passive polling, SSE, and logout teardown', () => {
    expect(isMeaningfulOperatorActivity('GET', '/auth/me')).toBe(true);
    expect(
      isMeaningfulOperatorActivity('POST', '/studios/std_1/orders/ord_1/payments/counter')
    ).toBe(true);
    expect(isMeaningfulOperatorActivity('PATCH', '/studios/std_1/orders/ord_1/status')).toBe(true);
    expect(
      isMeaningfulOperatorActivity('GET', '/studios/std_1/orders/ord_1/documents/ast_1/download')
    ).toBe(true);
    expect(isMeaningfulOperatorActivity('GET', '/admin/studios?status=active')).toBe(true);

    // Passive SSE & polled endpoints must not extend inactivity timer
    expect(isMeaningfulOperatorActivity('GET', '/studios/std_1/events')).toBe(false);
    expect(isMeaningfulOperatorActivity('GET', '/studios/std_1/metrics')).toBe(false);
    expect(isMeaningfulOperatorActivity('GET', '/studios/std_1/orders?status=open')).toBe(false);
    expect(isMeaningfulOperatorActivity('GET', '/studios/std_1/print-jobs?status=active')).toBe(
      false
    );
    expect(isMeaningfulOperatorActivity('GET', '/studios/std_1/printers')).toBe(false);
    expect(isMeaningfulOperatorActivity('GET', '/studios/std_1/devices')).toBe(false);
    expect(isMeaningfulOperatorActivity('GET', '/studios/std_1/paper-sizes')).toBe(false);
    expect(isMeaningfulOperatorActivity('GET', '/studios/std_1')).toBe(false);

    // Teardown & preflight excluded
    expect(isMeaningfulOperatorActivity('POST', '/auth/logout')).toBe(false);
    expect(isMeaningfulOperatorActivity('POST', '/auth/profile/close-account')).toBe(false);
    expect(isMeaningfulOperatorActivity('OPTIONS', '/auth/me')).toBe(false);
  });
});
