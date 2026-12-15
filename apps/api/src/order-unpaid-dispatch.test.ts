import { describe, expect, it } from 'vitest';
import { hashPassword } from '@snapprint/domain/server';
import { createTestApp } from './auth-test-helper.js';

describe('Unpaid Print Authorization & Confirmation Matrix (payment_required)', () => {
  const studioId = 'studio_unpaid_matrix';
  const item = {
    assetId: 'asset_matrix_1',
    filename: 'doc.pdf',
    paperSize: 'A4' as const,
    colorMode: 'black_and_white' as const,
    sides: 'single_sided' as const,
    orientation: 'portrait' as const,
    scaling: 'fit_to_page' as const,
    pageSelection: 'all',
    copies: 1,
    documentPageCount: 2,
    selectedPagesCount: 2,
    sheetsCount: 2,
    unitPriceMinor: 200,
    subtotalMinor: 400,
  };

  async function seedRoleMatrixEnv() {
    const ctx = await createTestApp();
    const now = new Date();
    const passwordHash = await hashPassword('Password123!');
    ctx.studios.push({
      id: studioId,
      slug: 'matrix-studio',
      name: 'Matrix Studio',
      status: 'active',
      settings: {
        currency: 'INR',
        maxActivePrinters: 2,
        autoApproveOrders: false,
        paymentPolicy: 'payment_required',
      },
      createdAt: now,
      updatedAt: now,
    });
    ctx.users.push(
      {
        id: 'usr_owner_m',
        email: 'owner@matrix.com',
        name: 'Owner',
        passwordHash,
        status: 'active',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'usr_staff_m',
        email: 'staff@matrix.com',
        name: 'Staff',
        passwordHash,
        status: 'active',
        createdAt: now,
        updatedAt: now,
      }
    );
    ctx.memberships.push(
      { userId: 'usr_owner_m', studioId, role: 'studio_owner', status: 'active', createdAt: now },
      { userId: 'usr_staff_m', studioId, role: 'studio_staff', status: 'active', createdAt: now }
    );
    await ctx.db.collection('studio_printers').insertOne({
      id: 'prn_matrix_1',
      studioId,
      name: 'Canon Matrix',
      role: 'primary',
      isColorSupported: false,
      supportedPaperSizes: ['A4'],
      duplexSupport: 'supported',
      supportedDuplexSizes: ['A4'],
      status: 'online',
      createdAt: now,
      updatedAt: now,
    });

    const ownerLogin = await ctx.app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'owner@matrix.com', password: 'Password123!' },
    });
    const staffLogin = await ctx.app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'staff@matrix.com', password: 'Password123!' },
    });
    return {
      ctx,
      ownerCookie: ownerLogin.cookies[0]!,
      staffCookie: staffLogin.cookies[0]!,
    };
  }

  async function seedUnpaidOrder(
    ctx: Awaited<ReturnType<typeof seedRoleMatrixEnv>>['ctx'],
    orderId: string
  ) {
    const now = new Date();
    await ctx.db.collection('orders').insertOne({
      orderId,
      orderNumber: `M-${orderId.slice(-4)}`,
      studioId,
      sessionId: 'sess_matrix_1',
      idempotencyKey: `idem_${orderId}`,
      items: [item],
      totalSheets: 2,
      totalAmountMinor: 400,
      paidAmountMinor: 0,
      currency: 'INR',
      status: 'submitted',
      paymentStatus: 'UNPAID',
      events: [],
      createdAt: now,
      updatedAt: now,
    });
  }

  it('blocks studio_owner from stranding UNPAID order in processing without confirmUnpaidPrint', async () => {
    const { ctx, ownerCookie } = await seedRoleMatrixEnv();
    await seedUnpaidOrder(ctx, 'ord_owner_noconfirm');

    const res = await ctx.app.inject({
      method: 'PATCH',
      url: `/studios/${studioId}/orders/ord_owner_noconfirm/status`,
      cookies: { [ownerCookie.name]: ownerCookie.value },
      payload: { status: 'processing' },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().code).toBe('PAYMENT_REQUIRED_BEFORE_PRINT');
    const orderDoc = await ctx.db.collection('orders').findOne({ orderId: 'ord_owner_noconfirm' });
    expect(orderDoc?.status).toBe('submitted');
  });

  it('blocks studio_staff from overriding UNPAID order even with confirmUnpaidPrint: true', async () => {
    const { ctx, staffCookie } = await seedRoleMatrixEnv();
    await seedUnpaidOrder(ctx, 'ord_staff_blocked');

    const res = await ctx.app.inject({
      method: 'PATCH',
      url: `/studios/${studioId}/orders/ord_staff_blocked/status`,
      cookies: { [staffCookie.name]: staffCookie.value },
      payload: { status: 'processing', confirmUnpaidPrint: true },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().code).toBe('PAYMENT_REQUIRED_BEFORE_PRINT');
    const jobs = await ctx.db
      .collection('print_jobs')
      .find({ orderId: 'ord_staff_blocked' })
      .toArray();
    expect(jobs).toHaveLength(0);
  });

  it('blocks studio_owner from printing UNPAID order even with confirmUnpaidPrint: true', async () => {
    const { ctx, ownerCookie } = await seedRoleMatrixEnv();
    await seedUnpaidOrder(ctx, 'ord_owner_confirmed');

    const res = await ctx.app.inject({
      method: 'PATCH',
      url: `/studios/${studioId}/orders/ord_owner_confirmed/status`,
      cookies: { [ownerCookie.name]: ownerCookie.value },
      payload: { status: 'processing', confirmUnpaidPrint: true },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().code).toBe('PAYMENT_REQUIRED_BEFORE_PRINT');
    const orderDoc = await ctx.db.collection('orders').findOne({ orderId: 'ord_owner_confirmed' });
    expect(orderDoc?.status).toBe('submitted');
    const jobs = await ctx.db
      .collection('print_jobs')
      .find({ orderId: 'ord_owner_confirmed' })
      .toArray();
    expect(jobs).toHaveLength(0);
  });

  it('records partial dispatch diagnostic when a multi-item order skips an unsupported item', async () => {
    const { ctx, ownerCookie } = await seedRoleMatrixEnv();
    const now = new Date();
    await ctx.db.collection('orders').insertOne({
      orderId: 'ord_partial_diag',
      orderNumber: 'M-PART',
      studioId,
      sessionId: 'sess_matrix_1',
      idempotencyKey: 'idem_partial_diag',
      items: [
        item,
        {
          ...item,
          assetId: 'asset_matrix_color',
          filename: 'color-poster.pdf',
          colorMode: 'color',
        },
      ],
      totalSheets: 4,
      totalAmountMinor: 800,
      paidAmountMinor: 800,
      currency: 'INR',
      status: 'submitted',
      paymentStatus: 'PAID',
      events: [],
      createdAt: now,
      updatedAt: now,
    });

    const res = await ctx.app.inject({
      method: 'PATCH',
      url: `/studios/${studioId}/orders/ord_partial_diag/status`,
      cookies: { [ownerCookie.name]: ownerCookie.value },
      payload: { status: 'processing' },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    const events = (body.events ?? []) as Array<{ reason?: string }>;
    expect(
      events.some(
        (e) =>
          String(e.reason ?? '').includes('Dispatch partial (1/2 queued)') &&
          String(e.reason ?? '').includes('color-poster.pdf') &&
          String(e.reason ?? '').includes('NO_COLOR_SUPPORT')
      )
    ).toBe(true);
    const jobs = await ctx.db
      .collection('print_jobs')
      .find({ orderId: 'ord_partial_diag' })
      .toArray();
    expect(jobs).toHaveLength(1);
  });
});
