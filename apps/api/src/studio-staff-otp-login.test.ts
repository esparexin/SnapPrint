import { describe, expect, it } from 'vitest';
import { OTP_LENGTH } from '@snapprint/contracts';
import { createTestApp } from './auth-test-helper.js';

describe('Invited Staff OTP Login & Activation', () => {
  it('activates invited studio_staff user and invited membership upon OTP verification', async () => {
    const { app, users, memberships, emailService } = await createTestApp();
    users.push({
      id: 'user_staff',
      email: 'staff@studio.com',
      name: 'Counter Staff',
      passwordHash: null,
      status: 'invited',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    memberships.push({
      userId: 'user_staff',
      studioId: 'studio_alpha',
      role: 'studio_staff',
      status: 'invited',
      createdAt: new Date(),
    });

    const reqRes = await app.inject({
      method: 'POST',
      url: '/auth/login/otp/request',
      headers: { origin: 'http://localhost:3000' },
      payload: { email: 'staff@studio.com' },
    });
    expect(reqRes.statusCode).toBe(200);

    const code = emailService
      .getLastEmailFor('staff@studio.com')
      ?.text.match(new RegExp(`\\b\\d{${OTP_LENGTH}}\\b`))![0];

    const verifyRes = await app.inject({
      method: 'POST',
      url: '/auth/login/otp/verify',
      headers: { origin: 'http://localhost:3000' },
      payload: { email: 'staff@studio.com', code },
    });

    expect(verifyRes.statusCode).toBe(200);
    const body = JSON.parse(verifyRes.payload);
    expect(body.user.status).toBe('active');
    expect(body.memberships).toHaveLength(1);
    expect(body.memberships[0]).toMatchObject({
      studioId: 'studio_alpha',
      role: 'studio_staff',
      status: 'active',
    });
    expect(verifyRes.headers['set-cookie']).toContain('snapprint_op=');
    expect(users[0].status).toBe('active');
    expect(memberships[0].status).toBe('active');
    await app.close();
  });

  it('blocks invited user whose membership was revoked from requesting or verifying login OTP', async () => {
    const { app, users, memberships } = await createTestApp();
    users.push({
      id: 'user_revoked_staff',
      email: 'revoked@studio.com',
      name: 'Revoked Staff',
      passwordHash: null,
      status: 'invited',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    memberships.push({
      userId: 'user_revoked_staff',
      studioId: 'studio_alpha',
      role: 'studio_staff',
      status: 'suspended',
      createdAt: new Date(),
    });

    const reqRes = await app.inject({
      method: 'POST',
      url: '/auth/login/otp/request',
      headers: { origin: 'http://localhost:3000' },
      payload: { email: 'revoked@studio.com' },
    });
    expect(reqRes.statusCode).toBe(403);
    expect(JSON.parse(reqRes.payload).code).toBe('USER_INACTIVE');

    const verifyRes = await app.inject({
      method: 'POST',
      url: '/auth/login/otp/verify',
      headers: { origin: 'http://localhost:3000' },
      payload: { email: 'revoked@studio.com', code: '1'.repeat(OTP_LENGTH) },
    });
    expect(verifyRes.statusCode).toBe(401);
    expect(JSON.parse(verifyRes.payload).code).toBe('INVALID_CREDENTIALS');
    await app.close();
  });
});
