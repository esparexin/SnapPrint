import { afterEach, describe, expect, it } from 'vitest';
import {
  MyStudiosResponseSchema,
  OperatorStudiosResponseSchema,
  PlatformStudioDetailsResponseSchema,
  StaffRosterArrayResponseSchema,
  StudioDetailsResponseSchema,
  StudioOnboardingProfileSchema,
  StudioPaperSizesResponseSchema,
  StudioPrintersResponseSchema,
  StudioProfileUpdateResponseSchema,
  StudioSchema,
  StudioSubscriptionResponseSchema,
  SubscriptionPlansResponseSchema,
} from '@snapprint/contracts';
import { seedPlatformEnvironment, PlatformTestContext } from './platform-admin-test-helper.js';

const SECRET_SENTINEL = 'rzp_live_super_secret_do_not_leak_999';

describe('API Response Security & Outbound Contract Validation', () => {
  let ctx: PlatformTestContext | null = null;

  afterEach(async () => {
    if (ctx) {
      await ctx.app.close();
      ctx = null;
    }
  });

  it('never leaks razorpayKeySecret across onboarding, operator, public, or admin endpoints and preserves gateway verification', async () => {
    ctx = await seedPlatformEnvironment();
    const ownerCookie = await ctx.login('owner@example.com');
    const adminCookie = await ctx.login('superadmin@snapprint.in');
    const ownerHeaders = { cookie: `${ownerCookie.name}=${ownerCookie.value}` };
    const adminHeaders = { cookie: `${adminCookie.name}=${adminCookie.value}` };

    // Create a studio as owner and verify Razorpay secret persistence
    const createRes = await ctx.app.inject({
      method: 'POST',
      url: '/studios',
      headers: ownerHeaders,
      payload: {
        name: 'Secret Safe Studio',
        slug: 'secret-safe-studio',
        location: { city: 'Hyderabad' },
      },
    });
    expect(createRes.statusCode).toBe(201);
    const created = StudioOnboardingProfileSchema.parse(createRes.json());
    expect(createRes.body).not.toContain('razorpayKeySecret');

    const verifyRes = await ctx.app.inject({
      method: 'POST',
      url: `/studios/${created.id}/verify-razorpay`,
      headers: ownerHeaders,
      payload: { keyId: 'rzp_test_safe1234', keySecret: SECRET_SENTINEL },
    });
    expect(verifyRes.statusCode).toBe(200);
    expect(verifyRes.body).not.toContain(SECRET_SENTINEL);

    // Verify secret IS stored internally in DB for gateway operations
    const dbDoc = await ctx.db.collection('studios').findOne({ id: created.id });
    expect(dbDoc?.razorpayKeySecret).toBe(SECRET_SENTINEL);

    // 1. GET /studios/me
    const meRes = await ctx.app.inject({
      method: 'GET',
      url: '/studios/me',
      headers: ownerHeaders,
    });
    expect(meRes.statusCode).toBe(200);
    expect(meRes.body).not.toContain(SECRET_SENTINEL);
    expect(meRes.body).not.toContain('razorpayKeySecret');
    const meParsed = MyStudiosResponseSchema.parse(meRes.json());
    expect(meParsed.studios.some((s) => s.id === created.id)).toBe(true);

    // 2. PATCH /studios/:studioId
    const patchRes = await ctx.app.inject({
      method: 'PATCH',
      url: `/studios/${created.id}`,
      headers: ownerHeaders,
      payload: { tagline: 'Fast prints' },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.body).not.toContain(SECRET_SENTINEL);
    expect(patchRes.body).not.toContain('razorpayKeySecret');
    StudioOnboardingProfileSchema.parse(patchRes.json());

    // 3. GET /operator/studios & GET /studios/:studioId & PATCH /studios/:studioId/profile & settings
    const opListRes = await ctx.app.inject({
      method: 'GET',
      url: '/operator/studios',
      headers: ownerHeaders,
    });
    expect(opListRes.statusCode).toBe(200);
    expect(opListRes.body).not.toContain(SECRET_SENTINEL);
    expect(opListRes.body).not.toContain('razorpayKeySecret');
    OperatorStudiosResponseSchema.parse(opListRes.json());

    const studioGetRes = await ctx.app.inject({
      method: 'GET',
      url: `/studios/${created.id}`,
      headers: ownerHeaders,
    });
    expect(studioGetRes.statusCode).toBe(200);
    expect(studioGetRes.body).not.toContain(SECRET_SENTINEL);
    StudioDetailsResponseSchema.parse(studioGetRes.json());

    const profRes = await ctx.app.inject({
      method: 'PATCH',
      url: `/studios/${created.id}/profile`,
      headers: ownerHeaders,
      payload: { tagline: 'Updated tagline' },
    });
    expect(profRes.statusCode).toBe(200);
    expect(profRes.body).not.toContain(SECRET_SENTINEL);
    StudioProfileUpdateResponseSchema.parse(profRes.json());

    const staffRes = await ctx.app.inject({
      method: 'GET',
      url: `/studios/${created.id}/staff`,
      headers: ownerHeaders,
    });
    expect(staffRes.statusCode).toBe(200);
    StaffRosterArrayResponseSchema.parse(staffRes.json());

    const subRes = await ctx.app.inject({
      method: 'GET',
      url: `/studios/${created.id}/subscription`,
      headers: ownerHeaders,
    });
    expect(subRes.statusCode).toBe(200);
    StudioSubscriptionResponseSchema.parse(subRes.json());

    const plansRes = await ctx.app.inject({
      method: 'GET',
      url: `/studios/${created.id}/subscription/plans`,
      headers: ownerHeaders,
    });
    expect(plansRes.statusCode).toBe(200);
    SubscriptionPlansResponseSchema.parse(plansRes.json());

    const setRes = await ctx.app.inject({
      method: 'PATCH',
      url: `/studios/${created.id}/settings`,
      headers: ownerHeaders,
      payload: { autoApproveOrders: true },
    });
    expect(setRes.statusCode).toBe(200);
    expect(setRes.body).not.toContain(SECRET_SENTINEL);
    StudioSchema.parse(setRes.json());

    // 4. Public & Admin views
    const pubRes = await ctx.app.inject({ method: 'GET', url: `/public/studios/${created.slug}` });
    expect(pubRes.statusCode).toBe(200);
    expect(pubRes.body).not.toContain(SECRET_SENTINEL);
    expect(pubRes.body).not.toContain('razorpayKeyId');

    const adminDetailsRes = await ctx.app.inject({
      method: 'GET',
      url: `/admin/studios/${created.id}/details`,
      headers: adminHeaders,
    });
    expect(adminDetailsRes.statusCode).toBe(200);
    expect(adminDetailsRes.body).not.toContain(SECRET_SENTINEL);
    PlatformStudioDetailsResponseSchema.parse(adminDetailsRes.json());

    const adminSettingsRes = await ctx.app.inject({
      method: 'PATCH',
      url: `/admin/studios/${created.id}/print-settings`,
      headers: adminHeaders,
      payload: { isAcceptingOrders: true },
    });
    expect(adminSettingsRes.statusCode).toBe(200);
    expect(adminSettingsRes.body).not.toContain(SECRET_SENTINEL);

    // 5. Printer & paper-size contract endpoints for studio_one
    const printersRes = await ctx.app.inject({
      method: 'GET',
      url: '/studios/studio_one/printers',
      headers: ownerHeaders,
    });
    expect(printersRes.statusCode).toBe(200);
    StudioPrintersResponseSchema.parse(printersRes.json());

    const sizesRes = await ctx.app.inject({
      method: 'GET',
      url: '/studios/studio_one/paper-sizes',
      headers: ownerHeaders,
    });
    expect(sizesRes.statusCode).toBe(200);
    StudioPaperSizesResponseSchema.parse(sizesRes.json());
  });
});
