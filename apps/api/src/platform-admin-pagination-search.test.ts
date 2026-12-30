import { describe, expect, it } from 'vitest';
import {
  ListPlatformAuditLogsResponseSchema,
  ListPlatformStudioOptionsResponseSchema,
  ListPlatformSubscriptionsResponseSchema,
  ListPlatformUsersResponseSchema,
  OrderListResponseSchema,
  StudioPrintJobsResponseSchema,
} from '@snapprint/contracts';
import { seedPlatformEnvironment } from './platform-admin-test-helper.js';

describe('Platform-Wide Pagination, Search, Filtering & Contract Symmetry', () => {
  it('enforces auth and returns contract-validated studio options and paginated subscriptions', async () => {
    const { app, login, db } = await seedPlatformEnvironment();
    const ownerCookie = await login('owner@example.com');
    const adminCookie = await login('superadmin@snapprint.in');

    const unauth = await app.inject({ method: 'GET', url: '/admin/subscriptions' });
    expect(unauth.statusCode).toBe(401);

    const forbidden = await app.inject({
      method: 'GET',
      url: '/admin/studios/options',
      cookies: { [ownerCookie.name]: ownerCookie.value },
    });
    expect(forbidden.statusCode).toBe(403);

    const optsRes = await app.inject({
      method: 'GET',
      url: '/admin/studios/options?search=two',
      cookies: { [adminCookie.name]: adminCookie.value },
    });
    expect(optsRes.statusCode).toBe(200);
    const opts = ListPlatformStudioOptionsResponseSchema.parse(JSON.parse(optsRes.payload));
    expect(opts.studios.map((s) => s.id)).toEqual(['studio_two']);

    await db.collection('subscriptions').insertOne({
      studioId: 'studio_two',
      plan: 'free',
      status: 'expired',
      startsAt: new Date('2026-10-01T10:00:00.000Z'),
      expiresAt: new Date('2026-10-31T10:00:00.000Z'),
      updatedAt: new Date('2026-10-31T10:00:00.000Z'),
    });

    const paidRes = await app.inject({
      method: 'GET',
      url: '/admin/subscriptions?filter=paid&search=one&sortBy=studio&sortDir=asc&limit=10&skip=0',
      cookies: { [adminCookie.name]: adminCookie.value },
    });
    expect(paidRes.statusCode).toBe(200);
    const paid = ListPlatformSubscriptionsResponseSchema.parse(JSON.parse(paidRes.payload));
    expect(paid.total).toBe(1);
    expect(paid.studios.map((s) => s.id)).toEqual(['studio_one']);
    expect(paid.counts).toMatchObject({ total: 2, paid: 1, expired: 1 });

    const invalidLimit = await app.inject({
      method: 'GET',
      url: '/admin/subscriptions?limit=999',
      cookies: { [adminCookie.name]: adminCookie.value },
    });
    expect(invalidLimit.statusCode).toBe(400);
    await app.close();
  });

  it('supports paginated server search on /admin/users and /admin/audit-logs with validation', async () => {
    const { app, login, db } = await seedPlatformEnvironment();
    const adminCookie = await login('superadmin@snapprint.in');

    await db.collection('platform_audit_logs').insertMany([
      {
        id: 'aud_1',
        actorId: 'admin_user',
        action: 'activate_studio',
        targetType: 'studio',
        targetId: 'studio_one',
        reason: 'Initial approval',
        timestamp: new Date('2026-12-01T10:00:00.000Z'),
      },
      {
        id: 'aud_2',
        actorId: 'admin_user',
        action: 'suspend_studio',
        targetType: 'studio',
        targetId: 'studio_two',
        reason: 'Billing check',
        timestamp: new Date('2026-12-02T10:00:00.000Z'),
      },
    ]);

    const usersRes = await app.inject({
      method: 'GET',
      url: '/admin/users?search=owner&scope=tenant&limit=10&skip=0',
      cookies: { [adminCookie.name]: adminCookie.value },
    });
    expect(usersRes.statusCode).toBe(200);
    const users = ListPlatformUsersResponseSchema.parse(JSON.parse(usersRes.payload));
    expect(users.users.map((u) => u.email)).toEqual(['owner@example.com']);
    expect(users.counts).toEqual({ all: 2, platform_admin: 1, tenant: 1 });

    const auditRes = await app.inject({
      method: 'GET',
      url: '/admin/audit-logs?search=Billing&limit=1&skip=0',
      cookies: { [adminCookie.name]: adminCookie.value },
    });
    expect(auditRes.statusCode).toBe(200);
    const audit = ListPlatformAuditLogsResponseSchema.parse(JSON.parse(auditRes.payload));
    expect(audit.total).toBe(1);
    expect(audit.auditLogs[0]?.id).toBe('aud_2');

    const badAudit = await app.inject({
      method: 'GET',
      url: '/admin/audit-logs?limit=500',
      cookies: { [adminCookie.name]: adminCookie.value },
    });
    expect(badAudit.statusCode).toBe(400);
    await app.close();
  });

  it('filters operator /orders and /jobs via server search while isolating tenants', async () => {
    const { app, login, db } = await seedPlatformEnvironment();
    const ownerCookie = await login('owner@example.com');
    const now = new Date('2026-12-10T10:00:00.000Z');

    await db.collection('orders').insertMany([
      {
        orderId: 'ord_a1b2c3d4e5f6',
        orderNumber: 'ORD-ALPHA1',
        studioId: 'studio_one',
        sessionId: 'sess_1',
        idempotencyKey: 'idem_1',
        customerName: 'Aarav Sharma',
        totalSheets: 2,
        totalAmountMinor: 400,
        paidAmountMinor: 400,
        currency: 'INR',
        status: 'submitted',
        paymentStatus: 'PAID',
        events: [],
        items: [],
        createdAt: now,
        updatedAt: now,
      },
      {
        orderId: 'ord_f6e5d4c3b2a1',
        orderNumber: 'ORD-ALPHA2',
        studioId: 'studio_two',
        sessionId: 'sess_2',
        idempotencyKey: 'idem_2',
        customerName: 'Aarav Foreign',
        totalSheets: 1,
        totalAmountMinor: 200,
        paidAmountMinor: 0,
        currency: 'INR',
        status: 'submitted',
        paymentStatus: 'UNPAID',
        events: [],
        items: [],
        createdAt: now,
        updatedAt: now,
      },
    ]);

    await db.collection('print_jobs').insertOne({
      jobId: 'job_search_1',
      studioId: 'studio_one',
      orderId: 'ord_a1b2c3d4e5f6',
      itemId: 'item_1',
      assetId: 'asset_1',
      targetPrinterId: 'printer_01',
      printerName: 'Brother HL-L2321D',
      colorMode: 'bw',
      paperSize: 'A4',
      sides: 'single',
      copies: 1,
      filename: 'thesis-final.pdf',
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    });

    const ordersRes = await app.inject({
      method: 'GET',
      url: '/studios/studio_one/orders?search=ALPHA&limit=10&skip=0',
      cookies: { [ownerCookie.name]: ownerCookie.value },
    });
    expect(ordersRes.statusCode).toBe(200);
    const ordersBody = OrderListResponseSchema.parse(JSON.parse(ordersRes.payload));
    expect(ordersBody.orders.map((o) => o.orderId)).toEqual(['ord_a1b2c3d4e5f6']);

    const jobsRes = await app.inject({
      method: 'GET',
      url: '/studios/studio_one/jobs?status=active&search=thesis&limit=25&skip=0',
      cookies: { [ownerCookie.name]: ownerCookie.value },
    });
    expect(jobsRes.statusCode).toBe(200);
    const jobsBody = StudioPrintJobsResponseSchema.parse(JSON.parse(jobsRes.payload));
    expect(jobsBody.jobs.map((j) => j.jobId)).toEqual(['job_search_1']);

    const invalidOrders = await app.inject({
      method: 'GET',
      url: '/studios/studio_one/orders?limit=999',
      cookies: { [ownerCookie.name]: ownerCookie.value },
    });
    expect(invalidOrders.statusCode).toBe(400);
    await app.close();
  });
});
