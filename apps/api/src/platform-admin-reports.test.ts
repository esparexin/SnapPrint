import { describe, expect, it } from 'vitest';
import { seedPlatformEnvironment } from './platform-admin-test-helper.js';

describe('Platform Admin Reporting & Studio Details Regression', () => {
  it('returns complete printer/owner/device details and accurate financial/print aggregations', async () => {
    const { app, db, login } = await seedPlatformEnvironment();
    const adminCookie = await login('superadmin@snapprint.in');
    const cookies = { [adminCookie.name]: adminCookie.value };
    const now = new Date();

    // Link ownerUserId on studio_one and seed an agent device
    await db
      .collection('studios')
      .updateOne({ id: 'studio_one' }, { $set: { ownerUserId: 'owner_user' } });
    await db.collection('agent_devices').insertOne({
      deviceId: 'dev_rep_1',
      studioId: 'studio_one',
      hostname: 'COUNTER-PC',
      osPlatform: 'win32',
      agentVersion: '1.2.0',
      deviceToken: 'dvt_rep_1',
      status: 'active',
      lastHeartbeatAt: now,
      createdAt: now,
    });

    // Seed orders: 1 paid (4000 minor), 1 partially paid (total 3000, paid 1000), 1 cancelled (9999)
    await db.collection('orders').insertMany([
      {
        orderId: 'ord_rep_paid_12345678',
        orderNumber: 'ORD-R1',
        studioId: 'studio_one',
        sessionId: 'sess_rep_1234567890ab',
        idempotencyKey: 'idem_rep_1',
        items: [
          {
            assetId: 'ast_1234567890abcdef',
            filename: 'notes.pdf',
            paperSize: 'A4',
            colorMode: 'black_and_white',
            sides: 'double_sided',
            orientation: 'portrait',
            scaling: 'fit_to_page',
            pageSelection: 'all',
            copies: 2,
            documentPageCount: 10,
            selectedPagesCount: 10,
            sheetsCount: 5,
            unitPriceMinor: 400,
            subtotalMinor: 4000,
          },
        ],
        totalSheets: 10,
        totalAmountMinor: 4000,
        paidAmountMinor: 4000,
        paymentStatus: 'PAID',
        currency: 'INR',
        status: 'completed',
        createdAt: now,
        updatedAt: now,
      },
      {
        orderId: 'ord_rep_part_12345678',
        orderNumber: 'ORD-R2',
        studioId: 'studio_one',
        sessionId: 'sess_rep_1234567890ab',
        idempotencyKey: 'idem_rep_2',
        items: [
          {
            assetId: 'ast_2234567890abcdef',
            filename: 'poster.pdf',
            paperSize: 'A3',
            colorMode: 'color',
            sides: 'single_sided',
            orientation: 'portrait',
            scaling: 'fit_to_page',
            pageSelection: 'all',
            copies: 1,
            documentPageCount: 2,
            selectedPagesCount: 2,
            sheetsCount: 2,
            unitPriceMinor: 1500,
            subtotalMinor: 3000,
          },
        ],
        totalSheets: 2,
        totalAmountMinor: 3000,
        paidAmountMinor: 1000,
        paymentStatus: 'PARTIALLY_PAID',
        currency: 'INR',
        status: 'submitted',
        createdAt: now,
        updatedAt: now,
      },
      {
        orderId: 'ord_rep_canc_12345678',
        orderNumber: 'ORD-R3',
        studioId: 'studio_one',
        sessionId: 'sess_rep_1234567890ab',
        idempotencyKey: 'idem_rep_3',
        items: [],
        totalSheets: 1,
        totalAmountMinor: 9999,
        paidAmountMinor: 0,
        paymentStatus: 'UNPAID',
        currency: 'INR',
        status: 'cancelled',
        createdAt: now,
        updatedAt: now,
      },
    ]);

    // Seed print jobs for studio_one
    await db.collection('print_jobs').insertMany([
      {
        jobId: 'job_rep_1',
        studioId: 'studio_one',
        orderId: 'ord_rep_paid_12345678',
        itemId: 'item_1',
        assetId: 'ast_1234567890abcdef',
        targetPrinterId: 'printer_01',
        printerName: 'Brother HL-L2321D',
        colorMode: 'bw',
        paperSize: 'A4',
        sides: 'double',
        copies: 2,
        filename: 'notes.pdf',
        status: 'completed',
        pagesPrinted: 20,
        totalPages: 20,
        createdAt: now,
        updatedAt: now,
        completedAt: now,
      },
      {
        jobId: 'job_rep_2',
        studioId: 'studio_one',
        orderId: 'ord_rep_part_12345678',
        itemId: 'item_1',
        assetId: 'ast_2234567890abcdef',
        targetPrinterId: 'printer_02',
        printerName: 'Canon Color',
        colorMode: 'color',
        paperSize: 'A3',
        sides: 'single',
        copies: 1,
        filename: 'poster.pdf',
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      },
    ]);

    // 1. Verify /details projection fix
    const detailsRes = await app.inject({
      method: 'GET',
      url: '/admin/studios/studio_one/details',
      cookies,
    });
    expect(detailsRes.statusCode).toBe(200);
    const details = JSON.parse(detailsRes.payload);
    expect(details.printers[0].name).toBe('Brother HL-L2321D');
    expect(details.printers[0].driverName).toBe('Brother Generic');
    expect(details.owner.id).toBe('owner_user');
    expect(details.devices[0].hostname).toBe('COUNTER-PC');
    expect(details.printStats.totalPagesPrinted).toBe(20);

    // 2. Verify /reports/summary aggregation
    const sumRes = await app.inject({
      method: 'GET',
      url: '/admin/studios/studio_one/reports/summary',
      cookies,
    });
    expect(sumRes.statusCode).toBe(200);
    const summary = JSON.parse(sumRes.payload);
    expect(summary.jobs.total).toBe(2);
    expect(summary.jobs.completed).toBe(1);
    expect(summary.jobs.pending).toBe(1);
    expect(summary.pages.totalPagesPrinted).toBe(20);
    expect(summary.pages.bwJobs).toBe(1);
    expect(summary.pages.duplexJobs).toBe(1);
    // Charges = 4000 + 3000 = 7000 (cancelled 9999 excluded!)
    expect(summary.financials.totalChargesMinor).toBe(7000);
    // Pending = (4000-4000) + (3000-1000) = 2000
    expect(summary.financials.pendingPaymentsMinor).toBe(2000);
    expect(summary.byPrinter).toHaveLength(2);
    expect(summary.byPaperSize.some((s: { paperSize: string }) => s.paperSize === 'A4')).toBe(true);

    // 3. Verify paginated orders & jobs isolated from studio_two
    const ordersRes = await app.inject({
      method: 'GET',
      url: '/admin/studios/studio_one/reports/orders?limit=2&skip=0',
      cookies,
    });
    expect(ordersRes.statusCode).toBe(200);
    expect(JSON.parse(ordersRes.payload).total).toBe(3);

    const studioTwoOrders = await app.inject({
      method: 'GET',
      url: '/admin/studios/studio_two/reports/orders',
      cookies,
    });
    expect(JSON.parse(studioTwoOrders.payload).total).toBe(0);

    await app.close();
  });
});
