import { describe, expect, it } from 'vitest';
import { createTestApp, seedTestStudio } from './auth-test-helper.js';

describe('User Profile & Account Closure Routes', () => {
  it('rejects unauthenticated requests to /auth/profile', async () => {
    const ctx = await createTestApp();
    const res = await ctx.app.inject({
      method: 'PATCH',
      url: '/auth/profile',
      payload: { name: 'Updated Name' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('allows authenticated operator to update name, mobile and address', async () => {
    const ctx = await createTestApp();
    const { cookies } = await seedTestStudio(ctx, 'studio_profile_1');

    const updateRes = await ctx.app.inject({
      method: 'PATCH',
      url: '/auth/profile',
      cookies,
      headers: {
        origin: 'http://localhost:3000',
      },
      payload: {
        name: 'New Operator Name',
        phone: '+919876543210',
        address: {
          addressLine1: 'Shop #10, MG Road',
          city: 'Bengaluru',
          state: 'Karnataka',
          pincode: '560001',
        },
      },
    });

    expect(updateRes.statusCode).toBe(200);
    const body = JSON.parse(updateRes.body);
    expect(body.user.name).toBe('New Operator Name');
    expect(body.user.phone).toBe('+919876543210');
    expect(body.user.address.city).toBe('Bengaluru');
    expect(body.user.address.pincode).toBe('560001');
  });

  it('rejects duplicate email during profile update', async () => {
    const ctx = await createTestApp();
    const { cookies } = await seedTestStudio(ctx, 'studio_profile_2');

    // Seed another user
    ctx.users.push({
      id: 'usr_existing',
      email: 'taken@example.com',
      name: 'Existing User',
      status: 'active',
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const res = await ctx.app.inject({
      method: 'PATCH',
      url: '/auth/profile',
      cookies,
      headers: {
        origin: 'http://localhost:3000',
      },
      payload: { email: 'taken@example.com' },
    });

    expect(res.statusCode).toBe(409);
    const body = JSON.parse(res.body);
    expect(body.code).toBe('EMAIL_ALREADY_IN_USE');
  });

  it('allows operator to close account with confirmation phrase', async () => {
    const ctx = await createTestApp();
    const { cookies } = await seedTestStudio(ctx, 'studio_closure_1');

    const res = await ctx.app.inject({
      method: 'POST',
      url: '/auth/profile/close-account',
      cookies,
      headers: {
        origin: 'http://localhost:3000',
      },
      payload: {
        confirmPhrase: 'CLOSE MY ACCOUNT',
        reason: 'Closing my printing business',
      },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.message).toBe('Account closed successfully');

    // Verify user marked closed
    const userDoc = ctx.users.find((u) => u.id === 'usr_studio_closure_1');
    expect(userDoc?.status).toBe('closed');
  });

  it('prevents account closure when active in-flight orders exist', async () => {
    const ctx = await createTestApp();
    const { cookies } = await seedTestStudio(ctx, 'studio_closure_active');

    // Add active order
    ctx.orders.push({
      orderId: 'ord_active_1',
      orderNumber: 'ORD-0001',
      studioId: 'studio_closure_active',
      sessionId: 'sess_1',
      idempotencyKey: 'idem_close_1',
      items: [],
      totalSheets: 1,
      totalAmountMinor: 1000,
      currency: 'INR',
      status: 'processing',
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const res = await ctx.app.inject({
      method: 'POST',
      url: '/auth/profile/close-account',
      cookies,
      headers: {
        origin: 'http://localhost:3000',
      },
      payload: {
        confirmPhrase: 'CLOSE MY ACCOUNT',
      },
    });

    expect(res.statusCode).toBe(409);
    const body = JSON.parse(res.body);
    expect(body.code).toBe('ACCOUNT_CLOSURE_PREVENTED');
  });
});
