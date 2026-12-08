import { describe, expect, it } from 'vitest';
import { createTestApp, seedTestStudio } from './auth-test-helper.js';
import { updatePlatformUserStatus } from './repositories/platform-user-admin.repository.js';
import { revokeStudioStaff } from './repositories/studio-staff.repository.js';

describe('Operator Session Security, Revocation & CSRF (Issue #199)', () => {
  it('revokes all sessions on account suspension so reactivation does not restore stale cookies', async () => {
    const ctx = await createTestApp();
    const { cookies } = await seedTestStudio(ctx, 'std_susp_1');
    const userId = 'usr_std_susp_1';

    expect((await ctx.app.inject({ method: 'GET', url: '/auth/me', cookies })).statusCode).toBe(
      200
    );

    await updatePlatformUserStatus(ctx.db, userId, 'suspended', 'admin_1');
    expect(ctx.sessions.every((s) => s.status === 'revoked')).toBe(true);
    expect((await ctx.app.inject({ method: 'GET', url: '/auth/me', cookies })).statusCode).toBe(
      401
    );

    // Reactivating user MUST NOT re-enable previously revoked session cookie
    await updatePlatformUserStatus(ctx.db, userId, 'active', 'admin_1');
    const afterReactivate = await ctx.app.inject({ method: 'GET', url: '/auth/me', cookies });
    expect(afterReactivate.statusCode).toBe(401);
    expect(JSON.parse(afterReactivate.payload).code).toBe('INVALID_SESSION');
    await ctx.app.close();
  });

  it('revokes sessions and clears cookie on OTP-verified security-sensitive email change', async () => {
    const ctx = await createTestApp();
    const { cookies } = await seedTestStudio(ctx, 'std_email_1');
    const headers = { origin: 'http://localhost:3000' };

    const reqCur = await ctx.app.inject({
      method: 'POST',
      url: '/auth/profile/email-change/request-current',
      cookies,
      headers,
      payload: {},
    });
    expect(reqCur.statusCode).toBe(200);
    const { challengeId } = JSON.parse(reqCur.body);
    const curCode = ctx.emailService
      .getLastEmailFor('std_email_1@example.com')!
      .text.match(/\b\d{6}\b/)![0];

    const verCur = await ctx.app.inject({
      method: 'POST',
      url: '/auth/profile/email-change/verify-current',
      cookies,
      headers,
      payload: { challengeId, code: curCode },
    });
    expect(verCur.statusCode).toBe(200);

    const reqNew = await ctx.app.inject({
      method: 'POST',
      url: '/auth/profile/email-change/request-new',
      cookies,
      headers,
      payload: { challengeId, newEmail: 'new-owner@example.com' },
    });
    expect(reqNew.statusCode).toBe(200);
    const newCode = ctx.emailService
      .getLastEmailFor('new-owner@example.com')!
      .text.match(/\b\d{6}\b/)![0];

    const confirmRes = await ctx.app.inject({
      method: 'POST',
      url: '/auth/profile/email-change/confirm',
      cookies,
      headers,
      payload: { challengeId, newEmail: 'new-owner@example.com', code: newCode },
    });
    expect(confirmRes.statusCode).toBe(200);
    expect(ctx.sessions.every((s) => s.status === 'revoked')).toBe(true);
    expect(confirmRes.headers['set-cookie']).toBeDefined();

    const afterChange = await ctx.app.inject({ method: 'GET', url: '/auth/me', cookies });
    expect(afterChange.statusCode).toBe(401);
    await ctx.app.close();
  });

  it('clamps active studio session immediately when promoted to platform_admin', async () => {
    const ctx = await createTestApp();
    const { cookies } = await seedTestStudio(ctx, 'std_promote_1');
    const userId = 'usr_std_promote_1';

    const beforePromoteExp = ctx.sessions[0].expiresAt.getTime();
    expect(beforePromoteExp - ctx.sessions[0].createdAt.getTime()).toBe(30 * 86400 * 1000);

    // Promote user to platform_admin while existing session is active
    ctx.memberships.push({
      userId,
      studioId: 'platform_scope',
      role: 'platform_admin',
      status: 'active',
      createdAt: new Date(),
    });

    const res = await ctx.app.inject({ method: 'GET', url: '/auth/me', cookies });
    expect(res.statusCode).toBe(200);
    expect(ctx.sessions[0].expiresAt.getTime() - ctx.sessions[0].createdAt.getTime()).toBe(
      24 * 3600 * 1000
    );
    expect(ctx.sessions[0].absoluteExpiresAt!.getTime() - ctx.sessions[0].createdAt.getTime()).toBe(
      7 * 86400 * 1000
    );
    await ctx.app.close();
  });

  it('preserves unrelated studio access when staff membership is revoked in one studio', async () => {
    const ctx = await createTestApp();
    const { cookies } = await seedTestStudio(ctx, 'std_primary_1');
    const userId = 'usr_std_primary_1';

    ctx.studios.push({
      id: 'std_second_2',
      slug: 'std-second-2',
      name: 'Second Studio',
      status: 'active',
      settings: { currency: 'INR', autoApproveOrders: false },
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    ctx.memberships.push({
      userId,
      studioId: 'std_second_2',
      role: 'studio_staff',
      status: 'active',
      createdAt: new Date(),
    });

    await revokeStudioStaff(ctx.db, 'std_second_2', userId);
    expect(
      (await ctx.app.inject({ method: 'GET', url: '/studios/std_second_2/orders', cookies }))
        .statusCode
    ).toBe(403);
    expect(
      (await ctx.app.inject({ method: 'GET', url: '/studios/std_primary_1/orders', cookies }))
        .statusCode
    ).toBe(200);
    await ctx.app.close();
  });

  it('enforces centralized CSRF Origin verification on mutating operator endpoints without affecting multi-device logout', async () => {
    const ctx = await createTestApp();
    const { studioId, cookies: device1Cookies } = await seedTestStudio(ctx, 'std_csrf_1');

    // Second device login creates independent session row
    const login2 = await ctx.app.inject({
      method: 'POST',
      url: '/auth/login',
      headers: { origin: 'http://localhost:3000' },
      payload: { email: `${studioId}@example.com`, password: 'Password123!' },
    });
    const device2Cookies = { [login2.cookies[0]!.name]: login2.cookies[0]!.value };
    expect(ctx.sessions).toHaveLength(2);

    // Cross-origin mutating request from untrusted origin blocked with 403 CSRF_ORIGIN_MISMATCH
    const evilPost = await ctx.app.inject({
      method: 'POST',
      url: `/studios/${studioId}/agent/pairing-keys`,
      cookies: device1Cookies,
      headers: { origin: 'https://evil.example.com' },
    });
    expect(evilPost.statusCode).toBe(403);
    expect(JSON.parse(evilPost.payload).code).toBe('CSRF_ORIGIN_MISMATCH');

    // Allowed production origin succeeds
    const allowedPost = await ctx.app.inject({
      method: 'POST',
      url: `/studios/${studioId}/agent/pairing-keys`,
      cookies: device1Cookies,
      headers: { origin: 'https://studio.snapprint.com' },
    });
    expect(allowedPost.statusCode).toBe(201);

    // Logout on device 1 revokes device 1 only; device 2 stays active
    await ctx.app.inject({
      method: 'POST',
      url: '/auth/logout',
      cookies: device1Cookies,
      headers: { origin: 'http://localhost:3000' },
    });
    expect(
      (await ctx.app.inject({ method: 'GET', url: '/auth/me', cookies: device1Cookies })).statusCode
    ).toBe(401);
    expect(
      (await ctx.app.inject({ method: 'GET', url: '/auth/me', cookies: device2Cookies })).statusCode
    ).toBe(200);
    await ctx.app.close();
  });
});
