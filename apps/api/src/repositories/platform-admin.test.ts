import { describe, expect, it } from 'vitest';
import {
  ListPlatformStudiosResponseSchema,
  PlatformStudioDetailsResponseSchema,
} from '@snapprint/contracts';
import { seedPlatformEnvironment } from '../platform-admin-test-helper.js';

describe('Platform Admin Studios Response Normalization', () => {
  it('GET /admin/studios and /details normalize BSON null optional fields to undefined', async () => {
    const { app, login, studios, users } = await seedPlatformEnvironment();
    const now = new Date('2026-11-24T10:00:00.000Z');

    users.push({
      id: 'owner_null_phone',
      email: 'legacy-owner@example.com',
      name: 'Legacy Owner',
      phone: null,
      status: 'active',
      createdAt: now,
      updatedAt: now,
    });

    studios.push({
      id: 'studio_legacy_nulls',
      slug: 'studio-legacy-nulls',
      name: 'Legacy Null Studio',
      status: 'onboarding',
      ownerUserId: 'owner_null_phone',
      tagline: null as unknown as string,
      contactPhone: null as unknown as string,
      contactEmail: null as unknown as string,
      location: {
        city: 'Hyderabad',
        state: null as unknown as string,
        pincode: null as unknown as string,
        addressLine: null as unknown as string,
      },
      settings: {
        currency: 'INR',
        autoApproveOrders: false,
        contactPhone: null as unknown as string,
        contactEmail: null as unknown as string,
        isAcceptingOrders: null as unknown as boolean,
      },
      payment: {
        enableCounterPayment: true,
        enableOnlinePayment: false,
        isRazorpayConfirmed: false,
        razorpayKeyId: null as unknown as string,
      },
      createdAt: now,
      updatedAt: now,
    });

    const adminCookie = await login('superadmin@snapprint.in');

    const listRes = await app.inject({
      method: 'GET',
      url: '/admin/studios',
      cookies: { [adminCookie.name]: adminCookie.value },
    });
    expect(listRes.statusCode).toBe(200);
    const parsedList = ListPlatformStudiosResponseSchema.parse(JSON.parse(listRes.payload));
    const legacyItem = parsedList.studios.find((s) => s.id === 'studio_legacy_nulls');
    expect(legacyItem).toBeDefined();
    expect(legacyItem?.contactEmail).toBeUndefined();
    expect(legacyItem?.contactPhone).toBeUndefined();
    expect(legacyItem?.ownerEmail).toBe('legacy-owner@example.com');
    expect(legacyItem?.isAcceptingOrders).toBeUndefined();
    expect(legacyItem?.payment?.razorpayKeyId).toBeUndefined();

    const detailsRes = await app.inject({
      method: 'GET',
      url: '/admin/studios/studio_legacy_nulls/details',
      cookies: { [adminCookie.name]: adminCookie.value },
    });
    expect(detailsRes.statusCode).toBe(200);
    const parsedDetails = PlatformStudioDetailsResponseSchema.parse(JSON.parse(detailsRes.payload));
    expect(parsedDetails.studio.contactEmail).toBeUndefined();
    expect(parsedDetails.studio.tagline).toBeUndefined();
    expect(parsedDetails.studio.location).toEqual({ city: 'Hyderabad' });
    expect(parsedDetails.owner?.phone).toBeUndefined();

    await app.close();
  });
});
