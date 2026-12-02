import { describe, expect, it } from 'vitest';
import { unbindAgentDevice } from './repositories/agent-device.repository.js';
import { createPrintJobs } from './repositories/print-job.repository.js';
import { checkStudioCheckoutAvailability } from './repositories/subscription.repository.js';
import { createWorkflowSampleOrder, seedWorkflowEnv } from './workflow-test-helper.js';

describe('End-to-End Order, Dispatch, Entitlement & Unbind Regressions', () => {
  it('counter payment returns processing order and status=open returns active orders', async () => {
    const { ctx, studioId, slug, sessionId, assetId, cookies, token } = await seedWorkflowEnv();
    const o1 = await createWorkflowSampleOrder(
      ctx,
      slug,
      sessionId,
      token,
      assetId,
      'idem_wf_open_1'
    );
    const o2 = await createWorkflowSampleOrder(
      ctx,
      slug,
      sessionId,
      token,
      assetId,
      'idem_wf_open_2'
    );
    const payRes = await ctx.app.inject({
      method: 'POST',
      url: `/studios/${studioId}/orders/${o1.orderId}/payments/counter`,
      cookies,
      headers: { 'x-studio-id': studioId },
      payload: { method: 'counter_cash', amountMinor: o1.totalAmountMinor, notes: 'Paid cash' },
    });
    expect(payRes.statusCode).toBe(200);
    expect(payRes.json().order.paymentStatus).toBe('PAID');
    expect(payRes.json().order.status).toBe('processing');

    const openRes = await ctx.app.inject({
      method: 'GET',
      url: `/studios/${studioId}/orders?status=open`,
      cookies,
      headers: { 'x-studio-id': studioId },
    });
    expect(openRes.statusCode).toBe(200);
    const ids = openRes.json().orders.map((o: { orderId: string }) => o.orderId);
    expect(ids).toEqual(expect.arrayContaining([o1.orderId, o2.orderId]));
  });

  it('records dispatch-skipped diagnostic when starting print on PAID order without printer', async () => {
    const { ctx, studioId, slug, sessionId, assetId, cookies, token } = await seedWorkflowEnv();
    const ord = await createWorkflowSampleOrder(
      ctx,
      slug,
      sessionId,
      token,
      assetId,
      'idem_wf_noprn_1'
    );
    await ctx.db
      .collection('studio_printers')
      .updateOne({ studioId, id: 'prn_wf_bw' }, { $set: { status: 'offline' } });
    await ctx.app.inject({
      method: 'POST',
      url: `/studios/${studioId}/orders/${ord.orderId}/payments/counter`,
      cookies,
      headers: { 'x-studio-id': studioId },
      payload: { method: 'counter_cash', amountMinor: ord.totalAmountMinor },
    });
    const patchRes = await ctx.app.inject({
      method: 'PATCH',
      url: `/studios/${studioId}/orders/${ord.orderId}/status`,
      cookies,
      headers: { 'x-studio-id': studioId },
      payload: { status: 'processing', reason: 'Operator clicked Start Print' },
    });
    expect(patchRes.statusCode).toBe(200);
    const events = (patchRes.json().events ?? []) as Array<{ reason?: string }>;
    expect(events.some((e) => String(e.reason ?? '').includes('Dispatch skipped'))).toBe(true);
  });

  it('releases unentitled print jobs back to pending instead of trapping in processing', async () => {
    const { ctx, studioId, slug, sessionId, assetId, token } = await seedWorkflowEnv();
    const ord = await createWorkflowSampleOrder(
      ctx,
      slug,
      sessionId,
      token,
      assetId,
      'idem_wf_unent_1'
    );
    await ctx.db
      .collection('subscriptions')
      .updateOne({ studioId }, { $set: { expiresAt: new Date(Date.now() - 86400000) } });
    await createPrintJobs(ctx.db, [
      {
        jobId: 'job_wf_unentitled',
        studioId,
        orderId: ord.orderId,
        itemId: 'item_1',
        assetId,
        targetPrinterId: 'prn_wf_bw',
        printerName: 'Laser B&W',
        deviceId: 'dev_wf_01',
        colorMode: 'bw',
        paperSize: 'A4',
        sides: 'single',
        copies: 1,
        filename: 'doc.pdf',
        status: 'pending',
        createdAt: new Date().toISOString(),
      },
    ]);
    const pollRes = await ctx.app.inject({
      method: 'GET',
      url: '/agent/jobs/pending',
      headers: { 'x-device-token': 'dvt_wf_01' },
    });
    expect(pollRes.statusCode).toBe(200);
    expect(pollRes.json().jobs).toHaveLength(0);
    const jobDoc = await ctx.db.collection('print_jobs').findOne({ jobId: 'job_wf_unentitled' });
    expect(jobDoc?.status).toBe('pending');
    expect(jobDoc?.claimedByDeviceId).toBeUndefined();
  });

  it('enforces studio.settings.isAcceptingOrders and clears printer deviceId on unbind', async () => {
    const { ctx, studioId } = await seedWorkflowEnv();
    const blocked = await checkStudioCheckoutAvailability(
      ctx.db,
      { id: studioId, status: 'active', settings: { isAcceptingOrders: false } },
      new Date(),
      true
    );
    expect(blocked.allowed).toBe(false);
    expect(await unbindAgentDevice(ctx.db, studioId, 'dev_wf_01')).toBe(true);
    const printer = await ctx.db.collection('studio_printers').findOne({ id: 'prn_wf_bw' });
    expect(printer?.status).toBe('offline');
    expect(printer?.deviceId).toBeUndefined();
  });
});
