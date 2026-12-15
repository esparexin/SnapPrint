import { describe, expect, it } from 'vitest';
import { hashPassword } from '@snapprint/domain/server';
import { createTestApp, seedTestStudio, TestAuthContext } from './auth-test-helper.js';

const ORIGIN_HEADERS = { origin: 'http://localhost:3000' };

function extractCode(ctx: TestAuthContext, email: string): string {
  const sent = ctx.emailService.getLastEmailFor(email);
  if (!sent) throw new Error(`No email sent to ${email}`);
  const match = sent.text.match(/\b\d{6}\b/);
  if (!match) throw new Error(`No OTP code in email to ${email}`);
  return match[0];
}

describe('Email Replacement Security, Uniqueness & Edge Cases (Issue #220)', () => {
  it('rejects unauthenticated requests and duplicate emails across active/closed/deleted/invited accounts', async () => {
    const ctx = await createTestApp();
    expect(
      (
        await ctx.app.inject({
          method: 'POST',
          url: '/auth/profile/email-change/request-current',
          headers: ORIGIN_HEADERS,
          payload: {},
        })
      ).statusCode
    ).toBe(401);

    const { cookies } = await seedTestStudio(ctx, 'std_dup_1');
    for (const status of ['active', 'closed', 'deleted', 'invited'] as const) {
      ctx.users.push({
        id: `usr_${status}`,
        email: `${status}@taken.com`,
        name: status,
        status,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    }

    const r1 = await ctx.app.inject({
      method: 'POST',
      url: '/auth/profile/email-change/request-current',
      cookies,
      headers: ORIGIN_HEADERS,
      payload: {},
    });
    const { challengeId } = JSON.parse(r1.body);
    await ctx.app.inject({
      method: 'POST',
      url: '/auth/profile/email-change/verify-current',
      cookies,
      headers: ORIGIN_HEADERS,
      payload: { challengeId, code: extractCode(ctx, 'std_dup_1@example.com') },
    });

    for (const status of ['active', 'closed', 'deleted', 'invited'] as const) {
      const res = await ctx.app.inject({
        method: 'POST',
        url: '/auth/profile/email-change/request-new',
        cookies,
        headers: ORIGIN_HEADERS,
        payload: { challengeId, newEmail: `${status}@taken.com` },
      });
      expect(res.statusCode).toBe(409);
      expect(JSON.parse(res.body).code).toBe('EMAIL_ALREADY_IN_USE');
    }

    const sameRes = await ctx.app.inject({
      method: 'POST',
      url: '/auth/profile/email-change/request-new',
      cookies,
      headers: ORIGIN_HEADERS,
      payload: { challengeId, newEmail: 'std_dup_1@example.com' },
    });
    expect(sameRes.statusCode).toBe(400);
    expect(JSON.parse(sameRes.body).code).toBe('SAME_EMAIL');
    await ctx.app.close();
  });

  it('prevents replay, cross-user challenge hijack, attempt exhaustion, lockout, and handles delivery failure & cancellation', async () => {
    const ctx = await createTestApp();
    const { cookies } = await seedTestStudio(ctx, 'std_sec_1');
    const now = new Date();
    ctx.users.push({
      id: 'usr_other_1',
      email: 'other@example.com',
      name: 'Other',
      passwordHash: await hashPassword('Password123!'),
      status: 'active',
      createdAt: now,
      updatedAt: now,
    });
    const login = await ctx.app.inject({
      method: 'POST',
      url: '/auth/login',
      headers: ORIGIN_HEADERS,
      payload: { email: 'other@example.com', password: 'Password123!' },
    });
    const otherCookies = { [login.cookies[0]!.name]: login.cookies[0]!.value };

    const r1 = await ctx.app.inject({
      method: 'POST',
      url: '/auth/profile/email-change/request-current',
      cookies,
      headers: ORIGIN_HEADERS,
      payload: {},
    });
    const { challengeId } = JSON.parse(r1.body);
    const curCode = extractCode(ctx, 'std_sec_1@example.com');

    // Cross-user hijack fails
    const hijack = await ctx.app.inject({
      method: 'POST',
      url: '/auth/profile/email-change/verify-current',
      cookies: otherCookies,
      headers: ORIGIN_HEADERS,
      payload: { challengeId, code: curCode },
    });
    expect(hijack.statusCode).toBe(400);

    // Cancel invalidates challenge & OTP
    expect(
      (
        await ctx.app.inject({
          method: 'POST',
          url: '/auth/profile/email-change/cancel',
          cookies,
          headers: ORIGIN_HEADERS,
          payload: { challengeId },
        })
      ).statusCode
    ).toBe(200);
    expect(
      (
        await ctx.app.inject({
          method: 'POST',
          url: '/auth/profile/email-change/verify-current',
          cookies,
          headers: ORIGIN_HEADERS,
          payload: { challengeId, code: curCode },
        })
      ).statusCode
    ).toBe(400);

    // Attempt exhaustion
    const r2 = await ctx.app.inject({
      method: 'POST',
      url: '/auth/profile/email-change/request-current',
      cookies,
      headers: ORIGIN_HEADERS,
      payload: {},
    });
    const c2 = JSON.parse(r2.body).challengeId;
    const realCode = extractCode(ctx, 'std_sec_1@example.com');
    for (let i = 0; i < 5; i++) {
      await ctx.app.inject({
        method: 'POST',
        url: '/auth/profile/email-change/verify-current',
        cookies,
        headers: ORIGIN_HEADERS,
        payload: { challengeId: c2, code: realCode === '000000' ? '111111' : '000000' },
      });
    }
    expect(
      (
        await ctx.app.inject({
          method: 'POST',
          url: '/auth/profile/email-change/verify-current',
          cookies,
          headers: ORIGIN_HEADERS,
          payload: { challengeId: c2, code: realCode },
        })
      ).statusCode
    ).toBe(400);

    // Delivery failure on OTP send in production returns 502 and leaves email unchanged
    const prodCtx = await createTestApp({ nodeEnv: 'production' });
    const { cookies: prodCookies } = await seedTestStudio(prodCtx, 'std_prod_fail');
    prodCtx.emailService.sendEmail = async () => {
      throw new Error('SMTP down');
    };
    const failSend = await prodCtx.app.inject({
      method: 'POST',
      url: '/auth/profile/email-change/request-current',
      cookies: prodCookies,
      headers: ORIGIN_HEADERS,
      payload: {},
    });
    expect(failSend.statusCode).toBe(502);
    expect(prodCtx.users[0]!.email).toBe('std_prod_fail@example.com');
    await prodCtx.app.close();

    // Locked account rejected
    ctx.users[0]!.lockoutUntil = new Date(Date.now() + 60_000);
    const lockedRes = await ctx.app.inject({
      method: 'POST',
      url: '/auth/profile/email-change/request-current',
      cookies,
      headers: ORIGIN_HEADERS,
      payload: {},
    });
    expect(lockedRes.statusCode).toBe(403);
    expect(JSON.parse(lockedRes.body).code).toBe('ACCOUNT_LOCKED');
    await ctx.app.close();
  });
});
