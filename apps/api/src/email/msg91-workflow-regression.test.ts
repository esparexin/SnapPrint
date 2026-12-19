import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEmailService } from './email-service.js';
import { createTestApp, seedTestStudio } from '../auth-test-helper.js';
import { sendStudioSubscriptionNotification } from '../repositories/platform-subscription-notify.repository.js';
import type { AppConfig } from '../config.js';
import { EMAIL_OTPS_COLLECTION } from '../repositories/otp.repository.js';

const ORIGIN_HEADERS = { origin: 'http://localhost:3000' };

function makeMsg91Service() {
  return createEmailService({
    nodeEnv: 'production',
    msg91AuthKey: 'test_msg91_authkey_secret',
    msg91EmailDomain: 'snap.palnadu.dev',
    msg91EmailFrom: 'otp@snap.palnadu.dev',
    msg91EmailTemplateId: 'snap_otp',
    zeptoMailFromName: 'SnapPrint',
  } as AppConfig);
}

describe('MSG91 End-to-End Email Workflows & Concurrency', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends valid MSG91 payloads for OTP login, resend after cooldown, and concurrent duplicate login requests', async () => {
    const sentPayloads: Record<string, unknown>[] = [];
    const mockFetch = vi.fn().mockImplementation(async (_url, init) => {
      sentPayloads.push(JSON.parse(init.body));
      return { ok: true, status: 200, json: async () => ({ status: 'success' }) };
    });
    vi.stubGlobal('fetch', mockFetch);

    const msg91 = makeMsg91Service();
    const ctx = await createTestApp();
    // Replace emailService on routes by registering routes via createTestApp's underlying app?
    // auth-test-helper uses ctx.emailService; wrap it to forward to real Msg91EmailService
    const origSend = ctx.emailService.sendEmail.bind(ctx.emailService);
    ctx.emailService.sendEmail = async (params) => {
      await msg91.sendEmail(params);
      await origSend(params);
    };

    ctx.users.push({
      id: 'user_owner_1',
      email: 'owner@snap.palnadu.dev',
      name: 'Owner',
      passwordHash: null,
      status: 'active',
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // Concurrent duplicate requests should serialize and dispatch only 1 email
    const [r1, r2] = await Promise.all([
      ctx.app.inject({
        method: 'POST',
        url: '/auth/login/otp/request',
        headers: ORIGIN_HEADERS,
        payload: { email: 'owner@snap.palnadu.dev' },
      }),
      ctx.app.inject({
        method: 'POST',
        url: '/auth/login/otp/request',
        headers: ORIGIN_HEADERS,
        payload: { email: 'owner@snap.palnadu.dev' },
      }),
    ]);
    expect(r1.statusCode).toBe(200);
    expect(r2.statusCode).toBe(200);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(sentPayloads[0]!.template_id).toBe('snap_otp');
    expect(sentPayloads[0]!.body).toBeUndefined();

    // Legitimate resend after cooldown expires dispatches a fresh OTP
    await ctx.db
      .collection(EMAIL_OTPS_COLLECTION)
      .updateMany(
        { email: 'owner@snap.palnadu.dev' },
        { $set: { lastSentAt: new Date(Date.now() - 120_000) } }
      );
    const r3 = await ctx.app.inject({
      method: 'POST',
      url: '/auth/login/otp/request',
      headers: ORIGIN_HEADERS,
      payload: { email: 'owner@snap.palnadu.dev' },
    });
    expect(r3.statusCode).toBe(200);
    expect(mockFetch).toHaveBeenCalledTimes(2);
    await ctx.app.close();
  });

  it('sends valid MSG91 notification payload for email-change completion and subscription notices without 422', async () => {
    const sentPayloads: Record<string, unknown>[] = [];
    const mockFetch = vi.fn().mockImplementation(async (_url, init) => {
      sentPayloads.push(JSON.parse(init.body));
      return { ok: true, status: 200, json: async () => ({ status: 'success' }) };
    });
    vi.stubGlobal('fetch', mockFetch);

    const msg91 = makeMsg91Service();
    const ctx = await createTestApp();
    const origSend = ctx.emailService.sendEmail.bind(ctx.emailService);
    ctx.emailService.sendEmail = async (params) => {
      await msg91.sendEmail(params);
      await origSend(params);
    };

    const { studioId, cookies } = await seedTestStudio(ctx, 'std_msg91_e2e');
    const r1 = await ctx.app.inject({
      method: 'POST',
      url: '/auth/profile/email-change/request-current',
      cookies,
      headers: ORIGIN_HEADERS,
      payload: {},
    });
    const { challengeId } = JSON.parse(r1.body);
    const curCode = ctx.emailService
      .getLastEmailFor('std_msg91_e2e@example.com')!
      .text.match(/\b\d{6}\b/)![0];

    await ctx.app.inject({
      method: 'POST',
      url: '/auth/profile/email-change/verify-current',
      cookies,
      headers: ORIGIN_HEADERS,
      payload: { challengeId, code: curCode },
    });
    await ctx.app.inject({
      method: 'POST',
      url: '/auth/profile/email-change/request-new',
      cookies,
      headers: ORIGIN_HEADERS,
      payload: { challengeId, newEmail: 'new-owner@example.com' },
    });
    const newCode = ctx.emailService
      .getLastEmailFor('new-owner@example.com')!
      .text.match(/\b\d{6}\b/)![0];

    const confirmRes = await ctx.app.inject({
      method: 'POST',
      url: '/auth/profile/email-change/confirm',
      cookies,
      headers: ORIGIN_HEADERS,
      payload: { challengeId, newEmail: 'new-owner@example.com', code: newCode },
    });
    expect(confirmRes.statusCode).toBe(200);
    expect(JSON.parse(confirmRes.body).notificationWarnings).toBeUndefined();

    // 2 OTPs + 2 security notifications = 4 calls
    expect(sentPayloads).toHaveLength(4);
    expect(sentPayloads[0]!.template_id).toBe('snap_otp');
    expect(sentPayloads[1]!.template_id).toBe('snap_otp');
    for (const notif of sentPayloads.slice(2)) {
      expect(notif.template_id).toBeUndefined();
      expect(notif.body).toMatchObject({ type: 'text/html', data: expect.any(String) });
      expect((notif.recipients as Array<Record<string, unknown>>)[0]!.variables).toBeUndefined();
    }

    // Subscription notification with 6-digit number in message still uses inline notification body
    const subRes = await sendStudioSubscriptionNotification(ctx.db, msg91, studioId, 'admin_1', {
      type: 'custom',
      message: 'Reference invoice 123456 for renewal.',
    });
    expect(subRes.ok).toBe(true);
    const subPayload = sentPayloads[4]!;
    expect(subPayload.template_id).toBeUndefined();
    expect(subPayload.body).toMatchObject({
      type: 'text/html',
      data: expect.stringContaining('123456'),
    });
    await ctx.app.close();
  });

  it('sends valid MSG91 payload for registration OTP and coalesces concurrent registration requests', async () => {
    const sentPayloads: Record<string, unknown>[] = [];
    const mockFetch = vi.fn().mockImplementation(async (_url, init) => {
      sentPayloads.push(JSON.parse(init.body));
      return { ok: true, status: 200, json: async () => ({ status: 'success' }) };
    });
    vi.stubGlobal('fetch', mockFetch);

    const msg91 = makeMsg91Service();
    const ctx = await createTestApp();
    const origSend = ctx.emailService.sendEmail.bind(ctx.emailService);
    ctx.emailService.sendEmail = async (params) => {
      await msg91.sendEmail(params);
      await origSend(params);
    };

    const regBody = {
      name: 'New Studio Owner',
      email: 'new-reg@snap.palnadu.dev',
      phone: '+919876543210',
      termsAccepted: true,
      termsVersion: '2026.1',
      privacyPolicyAccepted: true,
      privacyVersion: '2026.1',
    };

    const [r1, r2] = await Promise.all([
      ctx.app.inject({
        method: 'POST',
        url: '/auth/register',
        headers: ORIGIN_HEADERS,
        payload: regBody,
      }),
      ctx.app.inject({
        method: 'POST',
        url: '/auth/register',
        headers: ORIGIN_HEADERS,
        payload: regBody,
      }),
    ]);
    expect(r1.statusCode).toBe(200);
    expect(r2.statusCode).toBe(200);
    expect(sentPayloads).toHaveLength(1);
    expect(sentPayloads[0]!.template_id).toBe('snap_otp');
    await ctx.app.close();
  });
});
