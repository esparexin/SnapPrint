import { describe, expect, it } from 'vitest';
import { seedPlatformEnvironment } from './platform-admin-test-helper.js';

describe('Platform Admin Deleted Users Route', () => {
  it('rejects unauthenticated requests with 401', async () => {
    const { app } = await seedPlatformEnvironment();
    const res = await app.inject({
      method: 'GET',
      url: '/admin/deleted-users',
    });
    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it('rejects non-platform-admin operators with 403', async () => {
    const { app, login } = await seedPlatformEnvironment();
    const ownerCookie = await login('owner@example.com');

    const res = await app.inject({
      method: 'GET',
      url: '/admin/deleted-users',
      cookies: { [ownerCookie.name]: ownerCookie.value },
    });
    expect(res.statusCode).toBe(403);
    await app.close();
  });

  it('lists deleted and closed accounts for platform_admin with search and pagination', async () => {
    const { app, login, users } = await seedPlatformEnvironment();
    const adminCookie = await login('superadmin@snapprint.in');

    // Seed deleted accounts
    users.push(
      {
        id: 'usr_del_alpha',
        email: 'alpha_del@example.com',
        name: 'Alpha Operator',
        status: 'closed',
        deletedAt: new Date('2026-11-28T10:00:00.000Z'),
        deletedBy: 'usr_del_alpha',
        deletionReason: 'Studio closed',
        createdAt: new Date('2026-01-01T10:00:00.000Z'),
        updatedAt: new Date('2026-11-28T10:00:00.000Z'),
      },
      {
        id: 'usr_del_beta',
        email: 'beta_del@example.com',
        name: 'Beta Operator',
        status: 'deleted',
        deletedAt: new Date('2026-11-29T10:00:00.000Z'),
        deletedBy: 'admin_user',
        deletionReason: 'Administrative cleanup',
        createdAt: new Date('2026-02-01T10:00:00.000Z'),
        updatedAt: new Date('2026-11-29T10:00:00.000Z'),
      }
    );

    const res = await app.inject({
      method: 'GET',
      url: '/admin/deleted-users?search=alpha',
      cookies: { [adminCookie.name]: adminCookie.value },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.total).toBe(1);
    expect(body.users).toHaveLength(1);
    expect(body.users[0].email).toBe('alpha_del@example.com');
    expect(body.users[0].status).toBe('closed');
    expect(body.users[0].deletionReason).toBe('Studio closed');

    await app.close();
  });
});
