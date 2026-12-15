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

async function seedRoleUser(
  ctx: TestAuthContext,
  opts: {
    id: string;
    email: string;
    role: 'studio_staff' | 'platform_admin';
    studioId: string | null;
  }
) {
  const now = new Date();
  ctx.users.push({
    id: opts.id,
    email: opts.email,
    name: opts.role,
    passwordHash: await hashPassword('Password123!'),
    status: 'active',
    createdAt: now,
    updatedAt: now,
  });
  ctx.memberships.push({
    userId: opts.id,
    studioId: opts.studioId,
    role: opts.role,
    status: 'active',
    createdAt: now,
  });
  const login = await ctx.app.inject({
    method: 'POST',
    url: '/auth/login',
    headers: ORIGIN_HEADERS,
    payload: { email: opts.email, password: 'Password123!' },
  });
  return { [login.cookies[0]!.name]: login.cookies[0]!.value };
}

describe('Secure Login Email Replacement Workflow (Issue #220)', () => {
  it('completes 2-step OTP email replacement for owner, preserves account/studio bindings, notifies both mailboxes, and switches login email', async () => {
    const ctx = await createTestApp();
    const { studioId, cookies } = await seedTestStudio(ctx, 'std_ech_1');
    ctx.studios[0]!.ownerUserId = 'usr_std_ech_1';

    const reqCur = await ctx.app.inject({
      method: 'POST',
      url: '/auth/profile/email-change/request-current',
      cookies,
      headers: ORIGIN_HEADERS,
      payload: {},
    });
    expect(reqCur.statusCode).toBe(200);
    const { challengeId } = JSON.parse(reqCur.body);
    const curCode = extractCode(ctx, 'std_ech_1@example.com');

    const verCur = await ctx.app.inject({
      method: 'POST',
      url: '/auth/profile/email-change/verify-current',
      cookies,
      headers: ORIGIN_HEADERS,
      payload: { challengeId, code: curCode },
    });
    expect(verCur.statusCode).toBe(200);

    const reqNew = await ctx.app.inject({
      method: 'POST',
      url: '/auth/profile/email-change/request-new',
      cookies,
      headers: ORIGIN_HEADERS,
      payload: { challengeId, newEmail: 'NewOwner@Studio.com' },
    });
    expect(reqNew.statusCode).toBe(200);
    const newCode = extractCode(ctx, 'newowner@studio.com');

    const confirmRes = await ctx.app.inject({
      method: 'POST',
      url: '/auth/profile/email-change/confirm',
      cookies,
      headers: ORIGIN_HEADERS,
      payload: { challengeId, newEmail: 'newowner@studio.com', code: newCode },
    });
    expect(confirmRes.statusCode).toBe(200);
    const confirmBody = JSON.parse(confirmRes.body);
    expect(confirmBody.user.id).toBe('usr_std_ech_1');
    expect(confirmBody.user.email).toBe('newowner@studio.com');
    expect(confirmBody.sessionRevoked).toBe(true);

    expect(ctx.studios[0]!.id).toBe(studioId);
    expect(ctx.studios[0]!.ownerUserId).toBe('usr_std_ech_1');
    expect(ctx.memberships.find((m) => m.userId === 'usr_std_ech_1')?.studioId).toBe(studioId);

    expect(ctx.emailService.getLastEmailFor('std_ech_1@example.com')?.subject).toContain('Changed');
    expect(ctx.emailService.getLastEmailFor('newowner@studio.com')?.subject).toContain('Updated');

    const audits = await ctx.db.collection('platform_audit_logs').find({}).toArray();
    expect(audits.some((a) => a.action === 'user.login_email_changed')).toBe(true);
    expect(JSON.stringify(audits)).not.toContain(curCode);
    expect(JSON.stringify(audits)).not.toContain(newCode);

    const oldLoginReq = await ctx.app.inject({
      method: 'POST',
      url: '/auth/login/otp/request',
      headers: ORIGIN_HEADERS,
      payload: { email: 'std_ech_1@example.com' },
    });
    expect(oldLoginReq.statusCode).toBe(404);

    const newLoginReq = await ctx.app.inject({
      method: 'POST',
      url: '/auth/login/otp/request',
      headers: ORIGIN_HEADERS,
      payload: { email: 'newowner@studio.com' },
    });
    expect(newLoginReq.statusCode).toBe(200);
    const newLoginVer = await ctx.app.inject({
      method: 'POST',
      url: '/auth/login/otp/verify',
      headers: ORIGIN_HEADERS,
      payload: { email: 'newowner@studio.com', code: extractCode(ctx, 'newowner@studio.com') },
    });
    expect(newLoginVer.statusCode).toBe(200);
    expect(JSON.parse(newLoginVer.body).user.id).toBe('usr_std_ech_1');
    await ctx.app.close();
  });

  it('supports platform_admin and studio_staff via the same verified flow', async () => {
    const ctx = await createTestApp();
    const adminCookies = await seedRoleUser(ctx, {
      id: 'usr_admin_1',
      email: 'admin1@snapprint.in',
      role: 'platform_admin',
      studioId: 'platform_scope',
    });
    const staffCookies = await seedRoleUser(ctx, {
      id: 'usr_staff_1',
      email: 'staff1@snapprint.in',
      role: 'studio_staff',
      studioId: 'std_1',
    });

    for (const [cookies, oldEmail, newEmail] of [
      [adminCookies, 'admin1@snapprint.in', 'admin2@snapprint.in'],
      [staffCookies, 'staff1@snapprint.in', 'staff2@snapprint.in'],
    ] as const) {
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
        payload: { challengeId, code: extractCode(ctx, oldEmail) },
      });
      await ctx.app.inject({
        method: 'POST',
        url: '/auth/profile/email-change/request-new',
        cookies,
        headers: ORIGIN_HEADERS,
        payload: { challengeId, newEmail },
      });
      const done = await ctx.app.inject({
        method: 'POST',
        url: '/auth/profile/email-change/confirm',
        cookies,
        headers: ORIGIN_HEADERS,
        payload: { challengeId, newEmail, code: extractCode(ctx, newEmail) },
      });
      expect(done.statusCode).toBe(200);
      expect(JSON.parse(done.body).user.email).toBe(newEmail);
    }
    await ctx.app.close();
  });

  it('does not roll back committed email change when post-change notification delivery fails', async () => {
    const ctx = await createTestApp();
    const { cookies } = await seedTestStudio(ctx, 'std_notif_1');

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
      payload: { challengeId, code: extractCode(ctx, 'std_notif_1@example.com') },
    });
    await ctx.app.inject({
      method: 'POST',
      url: '/auth/profile/email-change/request-new',
      cookies,
      headers: ORIGIN_HEADERS,
      payload: { challengeId, newEmail: 'updated-notif@example.com' },
    });
    const newCode = extractCode(ctx, 'updated-notif@example.com');

    ctx.emailService.sendEmail = async () => {
      throw new Error('Provider timeout');
    };

    const confirmRes = await ctx.app.inject({
      method: 'POST',
      url: '/auth/profile/email-change/confirm',
      cookies,
      headers: ORIGIN_HEADERS,
      payload: { challengeId, newEmail: 'updated-notif@example.com', code: newCode },
    });
    expect(confirmRes.statusCode).toBe(200);
    const body = JSON.parse(confirmRes.body);
    expect(body.user.email).toBe('updated-notif@example.com');
    expect(body.notificationWarnings).toHaveLength(2);
    expect(ctx.users[0]!.email).toBe('updated-notif@example.com');
    await ctx.app.close();
  });
});
