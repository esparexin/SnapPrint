import { describe, expect, it } from 'vitest';
import { ListPlatformStudioOptionsResponseSchema } from '@snapprint/contracts';
import { seedPlatformEnvironment } from './platform-admin-test-helper.js';

describe('Platform Admin UX & Pagination Alignment', () => {
  it('aligns pending_onboarding directory filter with metrics count and supports skip pagination in studio options', async () => {
    const { app, login, db } = await seedPlatformEnvironment();
    const adminCookie = await login('superadmin@snapprint.in');
    const now = new Date('2026-12-20T10:00:00.000Z');

    await db.collection('studios').insertOne({
      id: 'studio_three',
      slug: 'pending-review-shop',
      name: 'Pending Review Shop',
      status: 'pending_review',
      createdAt: now,
      updatedAt: now,
    });

    const metricsRes = await app.inject({
      method: 'GET',
      url: '/admin/metrics',
      cookies: { [adminCookie.name]: adminCookie.value },
    });
    const metrics = JSON.parse(metricsRes.payload);
    expect(metrics.onboardingStudios).toBe(2);

    const pendingRes = await app.inject({
      method: 'GET',
      url: '/admin/studios?status=pending_onboarding&limit=10&skip=0',
      cookies: { [adminCookie.name]: adminCookie.value },
    });
    expect(pendingRes.statusCode).toBe(200);
    const pendingBody = JSON.parse(pendingRes.payload);
    expect(pendingBody.total).toBe(metrics.onboardingStudios);
    expect(pendingBody.studios.map((s: { id: string }) => s.id).sort()).toEqual([
      'studio_three',
      'studio_two',
    ]);

    const pagedOptsRes = await app.inject({
      method: 'GET',
      url: '/admin/studios/options?limit=1&skip=1',
      cookies: { [adminCookie.name]: adminCookie.value },
    });
    expect(pagedOptsRes.statusCode).toBe(200);
    const pagedOpts = ListPlatformStudioOptionsResponseSchema.parse(
      JSON.parse(pagedOptsRes.payload)
    );
    expect(pagedOpts.total).toBe(3);
    expect(pagedOpts.studios).toHaveLength(1);
    await app.close();
  });
});
