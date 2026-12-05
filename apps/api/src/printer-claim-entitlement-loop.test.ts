import { describe, expect, it } from 'vitest';
import { createWorkflowSampleOrder, seedWorkflowEnv } from './workflow-test-helper.js';
import { claimEligibleStudioJobs } from './printer-job-claim-helper.js';
import { createPrintJobs, findPrintJobsByOrderId } from './repositories/print-job.repository.js';
import { syncDiscoveredPrinters } from './repositories/printer-sync.repository.js';

function buildPendingBwJob(
  studioId: string,
  orderId: string,
  assetId: string,
  jobId: string,
  itemId: string,
  filename: string,
  createdAt = new Date().toISOString()
) {
  return {
    jobId,
    studioId,
    orderId,
    itemId,
    assetId,
    targetPrinterId: 'prn_wf_bw',
    printerName: 'Laser B&W',
    deviceId: 'dev_wf_01',
    colorMode: 'bw' as const,
    paperSize: 'A4' as const,
    sides: 'single' as const,
    copies: 1,
    filename,
    status: 'pending' as const,
    createdAt,
  };
}

async function seedPaidPendingJob(
  db: Awaited<ReturnType<typeof seedWorkflowEnv>>['ctx']['db'],
  studioId: string,
  order: { orderId: string; totalAmountMinor: number },
  assetId: string,
  paymentId: string,
  gatewayCapturedAt: string,
  jobId: string,
  filename: string
) {
  await db
    .collection('orders')
    .updateOne({ studioId, orderId: order.orderId }, { $set: { paymentStatus: 'PAID' } });
  await db.collection('payments').insertOne({
    paymentId,
    studioId,
    orderId: order.orderId,
    method: 'razorpay',
    currency: 'INR',
    status: 'SUCCEEDED',
    amountMinor: order.totalAmountMinor,
    gatewayCapturedAt,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  await createPrintJobs(db, [
    buildPendingBwJob(studioId, order.orderId, assetId, jobId, 'item_1', filename),
  ]);
}

describe('Expired Subscription Claim-Loop & Reconnect Throttling Regressions', () => {
  it('avoids claim-release write churn for unentitled jobs under expired subscriptions while still claiming pre-expiry paid jobs', async () => {
    const { ctx, studioId, slug, sessionId, assetId, token } = await seedWorkflowEnv();
    const expiredAt = new Date(Date.now() - 86_400_000);

    const postExpiryOrd = await createWorkflowSampleOrder(
      ctx,
      slug,
      sessionId,
      token,
      assetId,
      'idem_post_exp_1'
    );
    const preExpiryOrd = await createWorkflowSampleOrder(
      ctx,
      slug,
      sessionId,
      token,
      assetId,
      'idem_pre_exp_1'
    );
    await ctx.db
      .collection('subscriptions')
      .updateOne({ studioId }, { $set: { expiresAt: expiredAt } });
    await seedPaidPendingJob(
      ctx.db,
      studioId,
      postExpiryOrd,
      assetId,
      'pay_post_exp_123456',
      new Date().toISOString(),
      'job_post_exp',
      'post.pdf'
    );

    const staleMarker = new Date(Date.now() - 120_000);
    await ctx.db
      .collection('print_jobs')
      .updateOne({ jobId: 'job_post_exp' }, { $set: { updatedAt: staleMarker } });

    const claimedUnentitled = await claimEligibleStudioJobs(ctx.db, studioId, 'dev_wf_01');
    expect(claimedUnentitled).toHaveLength(0);
    const unchangedJob = await ctx.db.collection('print_jobs').findOne({ jobId: 'job_post_exp' });
    expect(unchangedJob?.status).toBe('pending');
    expect(unchangedJob?.claimedByDeviceId).toBeUndefined();
    expect(new Date(unchangedJob?.updatedAt as Date).getTime()).toBe(staleMarker.getTime());

    await seedPaidPendingJob(
      ctx.db,
      studioId,
      preExpiryOrd,
      assetId,
      'pay_pre_exp_1234567',
      new Date(expiredAt.getTime() - 3_600_000).toISOString(),
      'job_pre_exp',
      'pre.pdf'
    );

    const claimedEntitled = await claimEligibleStudioJobs(ctx.db, studioId, 'dev_wf_01');
    expect(claimedEntitled).toHaveLength(1);
    expect(claimedEntitled[0]?.jobId).toBe('job_pre_exp');
  });

  it('throttles steady-state status_only dispatch checks while flushing immediately on offline-to-online recovery', async () => {
    const { ctx, studioId, slug, sessionId, assetId, token } = await seedWorkflowEnv();
    const onlinePrinterPayload = [
      {
        printerId: 'prn_wf_bw',
        name: 'Laser B&W',
        driverName: 'Laser B&W',
        connectionType: 'usb' as const,
        isColorSupported: false,
        supportedPaperSizes: ['A4'],
        duplexSupport: 'unsupported' as const,
        supportedDuplexSizes: [],
        capabilityProvenance: 'manual_verified' as const,
        status: 'online' as const,
        isDefaultOsPrinter: true,
        lastSeenAt: new Date().toISOString(),
      },
    ];

    // 1st sync primes the safety-flush window for this studio
    await syncDiscoveredPrinters(
      ctx.db,
      studioId,
      onlinePrinterPayload,
      'dev_wf_01',
      'status_only'
    );

    const ord = await createWorkflowSampleOrder(
      ctx,
      slug,
      sessionId,
      token,
      assetId,
      'idem_throt_1'
    );
    await ctx.db
      .collection('orders')
      .updateOne({ studioId, orderId: ord.orderId }, { $set: { paymentStatus: 'PAID' } });

    // Immediate repeated steady-state online heartbeat should be throttled (0 dispatch churn)
    await syncDiscoveredPrinters(
      ctx.db,
      studioId,
      onlinePrinterPayload,
      'dev_wf_01',
      'status_only'
    );
    expect(await findPrintJobsByOrderId(ctx.db, ord.orderId, studioId)).toHaveLength(0);

    // Offline -> online transition must flush immediately bypassing throttle
    await ctx.db
      .collection('studio_printers')
      .updateOne({ studioId, id: 'prn_wf_bw' }, { $set: { status: 'offline' } });
    await syncDiscoveredPrinters(
      ctx.db,
      studioId,
      onlinePrinterPayload,
      'dev_wf_01',
      'status_only'
    );
    expect(await findPrintJobsByOrderId(ctx.db, ord.orderId, studioId)).toHaveLength(1);
  });

  it('does not starve an eligible pre-expiry paid job behind 25 older ineligible pending jobs', async () => {
    const { ctx, studioId, slug, sessionId, assetId, token } = await seedWorkflowEnv();
    const expiredAt = new Date(Date.now() - 86_400_000);
    const preOrd = await createWorkflowSampleOrder(
      ctx,
      slug,
      sessionId,
      token,
      assetId,
      'idem_beyond20_pre'
    );
    const ineligOrd = await createWorkflowSampleOrder(
      ctx,
      slug,
      sessionId,
      token,
      assetId,
      'idem_beyond20_post'
    );
    await ctx.db
      .collection('subscriptions')
      .updateOne({ studioId }, { $set: { expiresAt: expiredAt } });
    const baseTime = Date.now() - 600_000;
    await createPrintJobs(
      ctx.db,
      Array.from({ length: 25 }, (_, i) =>
        buildPendingBwJob(
          studioId,
          ineligOrd.orderId,
          assetId,
          `job_inelig_${i + 1}`,
          `item_${i + 1}`,
          `inelig_${i + 1}.pdf`,
          new Date(baseTime + i * 1000).toISOString()
        )
      )
    );
    await seedPaidPendingJob(
      ctx.db,
      studioId,
      preOrd,
      assetId,
      'pay_pre_beyond20_1',
      new Date(expiredAt.getTime() - 3_600_000).toISOString(),
      'job_beyond_20',
      'pre_beyond_20.pdf'
    );

    const claimed = await claimEligibleStudioJobs(ctx.db, studioId, 'dev_wf_01');
    expect(claimed).toHaveLength(1);
    expect(claimed[0]?.jobId).toBe('job_beyond_20');
  });
});
