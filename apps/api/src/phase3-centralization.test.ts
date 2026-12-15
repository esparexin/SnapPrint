import { describe, expect, it } from 'vitest';
import {
  AddStaffDirectRequestSchema,
  StandardApiErrorResponseSchema,
  ToggleCustomPaperSizeRequestSchema,
  VerifyRazorpayConfigRequestSchema,
  VerifySubscriptionPaymentRequestSchema,
} from '@snapprint/contracts';
import { hashPassword } from '@snapprint/domain/server';
import { createTestApp, seedTestStudio } from './auth-test-helper.js';
import { prepareOrderAdmission } from './repositories/printer-allowance.repository.js';

describe('Phase 3 Centralization & Shared Contract Boundaries', () => {
  it('validates newly centralized contracts and StandardApiErrorResponseSchema', () => {
    expect(
      StandardApiErrorResponseSchema.parse({
        statusCode: 401,
        code: 'DEVICE_UNAUTHORIZED',
        message: 'Missing x-device-token header.',
      }).code
    ).toBe('DEVICE_UNAUTHORIZED');
    expect(ToggleCustomPaperSizeRequestSchema.parse({ isEnabled: true }).isEnabled).toBe(true);
    expect(
      VerifyRazorpayConfigRequestSchema.parse({ keyId: 'rzp_test_1', keySecret: 'secret_123' })
        .keyId
    ).toBe('rzp_test_1');
    expect(
      AddStaffDirectRequestSchema.parse({ userId: 'usr_123456789012', role: 'studio_staff' }).role
    ).toBe('studio_staff');
    expect(() =>
      AddStaffDirectRequestSchema.parse({ userId: 'usr_123456789012', role: 'platform_admin' })
    ).toThrow();
    expect(
      VerifySubscriptionPaymentRequestSchema.parse({
        gatewayOrderId: 'order_1',
        gatewayPaymentId: 'pay_1',
        gatewaySignature: 'sig_1',
      }).gatewayOrderId
    ).toBe('order_1');
  });

  it('enforces centralized agent device auth and unbound checks across agent routes', async () => {
    const ctx = await createTestApp();
    const now = new Date();
    await ctx.db.collection('agent_devices').insertOne({
      deviceId: 'dev_active_p3',
      studioId: 'std_p3_test',
      hostname: 'DESK-P3',
      osPlatform: 'win32',
      agentVersion: '1.0.0',
      deviceToken: 'tok_active_p3',
      status: 'active',
      lastHeartbeatAt: now,
      createdAt: now,
    });
    await ctx.db.collection('agent_devices').insertOne({
      deviceId: 'dev_unbound_p3',
      studioId: 'std_p3_test',
      hostname: 'DESK-OLD',
      osPlatform: 'win32',
      agentVersion: '1.0.0',
      deviceToken: 'unbound_tok_old_p3',
      status: 'unbound',
      lastHeartbeatAt: now,
      createdAt: now,
    });

    for (const url of ['/agent/heartbeat', '/agent/printers', '/agent/jobs/pending']) {
      const method = url === '/agent/heartbeat' ? ('POST' as const) : ('GET' as const);
      const missing = await ctx.app.inject({ method, url });
      expect(missing.statusCode).toBe(401);
      expect(missing.json().code).toBe('DEVICE_UNAUTHORIZED');

      const unbound = await ctx.app.inject({
        method,
        url,
        headers: { 'x-device-token': 'tok_old_p3' },
      });
      expect(unbound.statusCode).toBe(401);
      expect(unbound.json().code).toBe('DEVICE_UNBOUND');

      const ok = await ctx.app.inject({
        method,
        url,
        headers: { 'x-device-token': 'tok_active_p3' },
      });
      expect(ok.statusCode).toBe(200);
    }
  });

  it('enforces centralized authenticateOperator in /auth/me and tenant conflict guards', async () => {
    const ctx = await createTestApp();
    const unauth = await ctx.app.inject({ method: 'GET', url: '/auth/me' });
    expect(unauth.statusCode).toBe(401);
    expect(unauth.json().code).toBe('UNAUTHORIZED');

    const { studioId, cookies } = await seedTestStudio(ctx, 'std_p3_auth');
    const me = await ctx.app.inject({
      method: 'GET',
      url: '/auth/me',
      cookies,
    });
    expect(me.statusCode).toBe(200);
    expect(me.json().user.id).toBe(`usr_${studioId}`);

    const conflict = await ctx.app.inject({
      method: 'GET',
      url: `/studios/${studioId}/paper-sizes`,
      cookies,
      headers: { 'x-studio-id': 'other_studio_999' },
    });
    expect(conflict.statusCode).toBe(400);
    expect(conflict.json().code).toBe('TENANT_ID_CONFLICT');
  });

  it('resolves custom paper sizes cleanly in order admission without redundant queries', async () => {
    const ctx = await createTestApp();
    const studioId = 'std_p3_cps';
    const now = new Date();
    ctx.users.push({
      id: 'usr_cps_p3',
      email: 'cpsp3@example.com',
      name: 'Owner',
      passwordHash: await hashPassword('Password123!'),
      status: 'active',
      createdAt: now,
      updatedAt: now,
    });
    await ctx.db.collection('studio_printers').insertOne({
      id: 'prn_p3_cps',
      studioId,
      name: 'Printer CPS',
      driverName: 'Driver CPS',
      role: 'active_bw',
      isColorSupported: false,
      supportedPaperSizes: ['cps_custom_p3'],
      status: 'online',
      isDefaultOsPrinter: true,
      lastSeenAt: now,
      createdAt: now,
      updatedAt: now,
    });
    await ctx.db.collection('studio_paper_sizes').insertOne({
      id: 'cps_custom_p3',
      studioId,
      printerId: 'prn_p3_cps',
      name: 'Passport 6x4',
      width: 6,
      height: 4,
      unit: 'in',
      isEnabled: true,
      createdAt: now,
      updatedAt: now,
    });
    await ctx.db.collection('photo_assets').insertOne({
      assetId: 'ast_p3_cps_123456',
      studioId,
      sessionId: 'sess_p3_cps_12345',
      originalFilename: 'passport.pdf',
      mimeType: 'application/pdf',
      storageKey: 'studios/std_p3_cps/sess_p3_cps_12345/ast_p3_cps_123456/passport.pdf',
      fileSizeBytes: 1024,
      pageCount: 2,
      uploadStatus: 'uploaded',
      createdAt: now,
    });

    const admitted = await prepareOrderAdmission(ctx.db, studioId, 'sess_p3_cps_12345', [
      {
        assetId: 'ast_p3_cps_123456',
        paperSize: 'cps_custom_p3',
        colorMode: 'black_and_white',
        sides: 'single_sided',
        copies: 1,
      },
    ]);
    expect(admitted.error).toBeUndefined();
    expect(admitted.items?.[0]?.paperSizeLabel).toContain('Passport 6x4');
  });
});
