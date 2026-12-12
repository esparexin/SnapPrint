import { describe, expect, it } from 'vitest';
import { ListPlatformUsersResponseSchema } from '@snapprint/contracts';
import { seedPlatformEnvironment } from '../platform-admin-test-helper.js';

describe('Platform Admin Users Directory Validation', () => {
  it('GET /admin/users normalizes null phone and invited status and excludes closed/deleted users', async () => {
    const { app, login, users, memberships } = await seedPlatformEnvironment();
    const now = new Date('2026-11-25T10:00:00.000Z');
    users.push(
      {
        id: 'invited_user',
        email: 'invited@example.com',
        name: 'Invited Staff',
        phone: null,
        status: 'invited',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'suspended_staff',
        email: 'suspended-staff@example.com',
        name: 'Suspended Staff',
        phone: null,
        status: 'suspended',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'closed_user',
        email: 'closed@example.com',
        name: 'Closed Owner',
        phone: null,
        status: 'closed',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'deleted_user',
        email: 'deleted@example.com',
        name: 'Deleted Staff',
        phone: null,
        status: 'deleted',
        createdAt: now,
        updatedAt: now,
      }
    );
    memberships.push(
      {
        userId: 'invited_user',
        studioId: 'studio_one',
        role: 'studio_staff',
        status: 'invited',
        createdAt: now,
      },
      {
        userId: 'suspended_staff',
        studioId: 'studio_one',
        role: 'studio_staff',
        status: 'suspended',
        createdAt: now,
      }
    );

    const adminCookie = await login('superadmin@snapprint.in');
    const res = await app.inject({
      method: 'GET',
      url: '/admin/users',
      cookies: { [adminCookie.name]: adminCookie.value },
    });

    expect(res.statusCode).toBe(200);
    const parsed = ListPlatformUsersResponseSchema.parse(JSON.parse(res.payload));
    expect(parsed.total).toBe(4);
    expect(parsed.users.map((u) => u.id)).not.toContain('closed_user');
    expect(parsed.users.map((u) => u.id)).not.toContain('deleted_user');
    const invited = parsed.users.find((u) => u.id === 'invited_user');
    expect(invited).toMatchObject({
      status: 'pending_verification',
      role: 'studio_staff',
      studioId: 'studio_one',
      studioName: 'Studio One',
    });
    expect(invited?.phone).toBeUndefined();
    const suspended = parsed.users.find((u) => u.id === 'suspended_staff');
    expect(suspended).toMatchObject({
      status: 'suspended',
      role: 'studio_staff',
      studioId: 'studio_one',
      studioName: 'Studio One',
    });
    await app.close();
  });
});
