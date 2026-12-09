import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestApp } from './auth-test-helper.js';
import { createOperatorSession } from './repositories/operator-session.repository.js';
import { hashSessionToken, OPERATOR_COOKIE_NAME_DEV } from './auth-utils.js';

describe('Persistent Operator Session Lifecycle & Policy (Issue #199)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  async function seedUser(
    ctx: Awaited<ReturnType<typeof createTestApp>>,
    role: 'studio_owner' | 'studio_staff' | 'platform_admin',
    studioId = 'std_life_1'
  ) {
    const now = new Date();
    const userId = `usr_${role}`;
    ctx.users.push({
      id: userId,
      email: `${role}@example.com`,
      name: role,
      status: 'active',
      createdAt: now,
      updatedAt: now,
    });
    if (role !== 'platform_admin') {
      ctx.studios.push({
        id: studioId,
        slug: `${studioId.replace(/_/g, '-')}-slug`,
        name: 'Lifecycle Studio',
        status: 'active',
        settings: { currency: 'INR', autoApproveOrders: false },
        createdAt: now,
        updatedAt: now,
      });
    }
    ctx.memberships.push({
      userId,
      studioId: role === 'platform_admin' ? 'platform_scope' : studioId,
      role,
      status: 'active',
      createdAt: now,
    });
    return { userId, email: `${role}@example.com`, studioId };
  }

  async function otpLogin(
    ctx: Awaited<ReturnType<typeof createTestApp>>,
    email: string
  ): Promise<{ name: string; value: string; expires?: Date }> {
    await ctx.app.inject({
      method: 'POST',
      url: '/auth/login/otp/request',
      headers: { origin: 'http://localhost:3000' },
      payload: { email },
    });
    const sent = ctx.emailService.getLastEmailFor(email);
    const verify = await ctx.app.inject({
      method: 'POST',
      url: '/auth/login/otp/verify',
      headers: { origin: 'http://localhost:3000' },
      payload: { email, code: sent!.otp! },
    });
    expect(verify.statusCode).toBe(200);
    return verify.cookies[0] as { name: string; value: string; expires?: Date };
  }

  it('enforces 30d idle + 90d absolute cap, 6h throttle, and excludes passive polling for studio owner & staff', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));

    const ctx = await createTestApp();
    const { studioId } = await seedUser(ctx, 'studio_owner');
    const cookie = await otpLogin(ctx, 'studio_owner@example.com');

    expect(ctx.sessions[0].expiresAt.toISOString()).toBe('2026-01-31T00:00:00.000Z');
    expect(ctx.sessions[0].absoluteExpiresAt?.toISOString()).toBe('2026-04-01T00:00:00.000Z');

    // +3h (< 6h threshold): GET /auth/me succeeds without DB renewal or Set-Cookie
    vi.setSystemTime(new Date('2026-01-01T03:00:00.000Z'));
    const earlyMe = await ctx.app.inject({
      method: 'GET',
      url: '/auth/me',
      cookies: { [cookie.name]: cookie.value },
    });
    expect(earlyMe.statusCode).toBe(200);
    expect(earlyMe.headers['set-cookie']).toBeUndefined();

    // +7h (>= 6h threshold), passive GET /orders MUST NOT renew
    vi.setSystemTime(new Date('2026-01-01T07:00:00.000Z'));
    const polledOrders = await ctx.app.inject({
      method: 'GET',
      url: `/studios/${studioId}/orders`,
      cookies: { [cookie.name]: cookie.value },
    });
    expect(polledOrders.statusCode).toBe(200);
    expect(polledOrders.headers['set-cookie']).toBeUndefined();
    expect(ctx.sessions[0].lastActiveAt.toISOString()).toBe('2026-01-01T00:00:00.000Z');

    // +7h, meaningful GET /auth/me MUST renew DB + Set-Cookie
    const renewedMe = await ctx.app.inject({
      method: 'GET',
      url: '/auth/me',
      cookies: { [cookie.name]: cookie.value },
    });
    expect(renewedMe.statusCode).toBe(200);
    expect(renewedMe.headers['set-cookie']).toBeDefined();
    expect(ctx.sessions[0].expiresAt.toISOString()).toBe('2026-01-31T07:00:00.000Z');

    // Idle for 30 days -> expires
    vi.setSystemTime(new Date('2026-03-02T07:00:01.000Z'));
    const expiredMe = await ctx.app.inject({
      method: 'GET',
      url: '/auth/me',
      cookies: { [cookie.name]: cookie.value },
    });
    expect(expiredMe.statusCode).toBe(401);

    // Studio staff shares 30d/90d policy and expires at 90d hard absolute cap even when active
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
    await seedUser(ctx, 'studio_staff', studioId);
    const staffCookie = await otpLogin(ctx, 'studio_staff@example.com');
    for (const day of [20, 40, 60, 80]) {
      vi.setSystemTime(
        new Date(new Date('2026-01-01T00:00:00.000Z').getTime() + day * 86400 * 1000)
      );
      const res = await ctx.app.inject({
        method: 'GET',
        url: '/auth/me',
        cookies: { [staffCookie.name]: staffCookie.value },
      });
      expect(res.statusCode).toBe(200);
    }
    vi.setSystemTime(new Date('2026-04-01T00:00:01.000Z'));
    const pastAbsolute = await ctx.app.inject({
      method: 'GET',
      url: '/auth/me',
      cookies: { [staffCookie.name]: staffCookie.value },
    });
    expect(pastAbsolute.statusCode).toBe(401);
    await ctx.app.close();
  });

  it('enforces Platform Admin 24h idle and 7d max absolute cap', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));

    const ctx = await createTestApp();
    await seedUser(ctx, 'platform_admin');
    const cookie = await otpLogin(ctx, 'platform_admin@example.com');

    expect(ctx.sessions[0].expiresAt.toISOString()).toBe('2026-01-02T00:00:00.000Z');
    expect(ctx.sessions[0].absoluteExpiresAt?.toISOString()).toBe('2026-01-08T00:00:00.000Z');

    // Renew every 20h across days 1..6 via meaningful /admin/metrics (< 24h idle, >= 6h threshold)
    const baseMs = new Date('2026-01-01T00:00:00.000Z').getTime();
    for (let step = 1; step <= 7; step++) {
      vi.setSystemTime(baseMs + step * 20 * 3600 * 1000);
      const ok = await ctx.app.inject({
        method: 'GET',
        url: '/admin/metrics',
        cookies: { [cookie.name]: cookie.value },
      });
      expect(ok.statusCode).toBe(200);
    }

    // At day 7 -> absolute cap enforced
    vi.setSystemTime(new Date('2026-01-08T00:00:00.000Z'));
    const expired = await ctx.app.inject({
      method: 'GET',
      url: '/admin/metrics',
      cookies: { [cookie.name]: cookie.value },
    });
    expect(expired.statusCode).toBe(401);

    // 24h inactivity also expires platform_admin before 7d absolute cap
    vi.setSystemTime(new Date('2026-02-01T00:00:00.000Z'));
    const cookie2 = await otpLogin(ctx, 'platform_admin@example.com');
    vi.setSystemTime(new Date('2026-02-02T00:00:00.000Z'));
    const idleExpired = await ctx.app.inject({
      method: 'GET',
      url: '/admin/metrics',
      cookies: { [cookie2.name]: cookie2.value },
    });
    expect(idleExpired.statusCode).toBe(401);
    await ctx.app.close();
  });

  it('maintains backward compatibility for legacy 24h sessions without extending past original expiry', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const start = new Date('2026-01-01T00:00:00.000Z');
    vi.setSystemTime(start);

    const ctx = await createTestApp();
    const { userId } = await seedUser(ctx, 'studio_owner');
    const rawToken = 'legacy_raw_token_1234567890abcdef1234567890abcdef';
    const legacyExpires = new Date('2026-01-02T00:00:00.000Z');
    await createOperatorSession(ctx.db, {
      sessionId: hashSessionToken(rawToken),
      userId,
      status: 'active',
      createdAt: start.toISOString(),
      expiresAt: legacyExpires.toISOString(),
      lastActiveAt: start.toISOString(),
    });

    vi.setSystemTime(new Date('2026-01-01T12:00:00.000Z'));
    const validRes = await ctx.app.inject({
      method: 'GET',
      url: '/auth/me',
      cookies: { [OPERATOR_COOKIE_NAME_DEV]: rawToken },
    });
    expect(validRes.statusCode).toBe(200);
    expect(ctx.sessions[0].expiresAt).toEqual(legacyExpires);

    vi.setSystemTime(new Date('2026-01-02T00:00:01.000Z'));
    const expiredRes = await ctx.app.inject({
      method: 'GET',
      url: '/auth/me',
      cookies: { [OPERATOR_COOKIE_NAME_DEV]: rawToken },
    });
    expect(expiredRes.statusCode).toBe(401);
    await ctx.app.close();
  });
});
