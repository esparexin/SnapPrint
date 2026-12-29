import { afterEach, describe, expect, it } from 'vitest';
import { createTestApp, seedTestStudio, TestAuthContext } from './auth-test-helper.js';

describe('PATCH /studios/:studioId Partial Update Preservation (PR 3)', () => {
  let ctx: TestAuthContext | null = null;
  afterEach(async () => {
    if (ctx) {
      await ctx.app.close();
      ctx = null;
    }
  });

  it('preserves Prints Allowed, disabled limit state, payment, and workingHours across unrelated PATCHes', async () => {
    ctx = await createTestApp();
    const { studioId, cookies } = await seedTestStudio(ctx, 'std_partial_keep');
    const studio = ctx.studios.find((s) => s.id === studioId)!;
    studio.workingHours = { openTime: '08:00', closeTime: '22:30', closedDays: ['friday'] };
    studio.payment = {
      enableCounterPayment: true,
      enableOnlinePayment: true,
      isRazorpayConfirmed: true,
    };

    const patchProfile = (payload: Record<string, unknown>) =>
      ctx!.app.inject({ method: 'PATCH', url: `/studios/${studioId}/profile`, cookies, payload });
    const patchStudio = (payload: Record<string, unknown>) =>
      ctx!.app.inject({
        method: 'PATCH',
        url: `/studios/${studioId}`,
        cookies,
        headers: { 'x-studio-id': studioId },
        payload,
      });

    expect(
      (await patchProfile({ isAutoPrintEnabled: true, autoPrintMaxPages: 75 })).statusCode
    ).toBe(200);
    expect(
      (await patchStudio({ capabilities: { supportedPaperSizes: ['A4', 'A3'] } })).statusCode
    ).toBe(200);
    expect((await patchStudio({ tagline: 'Preserve all existing fields' })).statusCode).toBe(200);
    expect((await patchStudio({ workingHours: { closeTime: '23:00' } })).statusCode).toBe(200);

    const afterEnabled = ctx.studios.find((s) => s.id === studioId)!;
    expect(afterEnabled.capabilities).toMatchObject({
      isAutoPrintEnabled: true,
      autoPrintMaxPages: 75,
      supportedPaperSizes: ['A4', 'A3'],
    });
    expect(afterEnabled.workingHours).toEqual({
      openTime: '08:00',
      closeTime: '23:00',
      closedDays: ['friday'],
    });
    expect(afterEnabled.payment).toMatchObject({
      enableCounterPayment: true,
      enableOnlinePayment: true,
      isRazorpayConfirmed: true,
    });

    // Now disable Prints Allowed and ensure partial PATCH does NOT re-enable it or reset limit to 30
    expect((await patchProfile({ isAutoPrintEnabled: false })).statusCode).toBe(200);
    expect(
      (await patchStudio({ capabilities: { supportedPaperSizes: ['A4', 'A5'] } })).statusCode
    ).toBe(200);
    const afterDisabled = ctx.studios.find((s) => s.id === studioId)!;
    expect(afterDisabled.capabilities?.isAutoPrintEnabled).toBe(false);
    expect(afterDisabled.capabilities?.autoPrintMaxPages).toBe(75);
    expect(afterDisabled.capabilities?.supportedPaperSizes).toEqual(['A4', 'A5']);
  });

  it('GET /studios/me handles owned studios with partial location (missing city) without throwing', async () => {
    ctx = await createTestApp();
    const { cookies } = await seedTestStudio(ctx, 'std_partial_loc_me');
    const studio = ctx.studios.find((s) => s.id === 'std_partial_loc_me')!;
    studio.ownerUserId = 'usr_std_partial_loc_me';
    studio.status = 'onboarding';
    studio.location = { addressLine: 'Main Road' } as never;

    const res = await ctx.app.inject({
      method: 'GET',
      url: '/studios/me',
      cookies,
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.studios).toHaveLength(1);
    expect(body.studios[0].id).toBe('std_partial_loc_me');
    expect(body.studios[0].readiness.canActivate).toBe(false);
    expect(body.studios[0].readiness.errors).toContain('Operational city/town is required');
  });
});
