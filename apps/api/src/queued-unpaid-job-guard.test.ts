import { describe, expect, it } from 'vitest';
import { createWorkflowSampleOrder, seedWorkflowEnv } from './workflow-test-helper.js';

describe('Queued Unpaid Print Job Guards (Claim, Download, Requeue)', () => {
  it('blocks queued unpaid jobs from agent claim, document download, and requeue without starving paid jobs', async () => {
    const { ctx, studioId, slug, sessionId, assetId, cookies, token } = await seedWorkflowEnv();
    const unpaidOrd = await createWorkflowSampleOrder(
      ctx,
      slug,
      sessionId,
      token,
      assetId,
      'idem_q_unpaid_1'
    );
    const paidOrd = await createWorkflowSampleOrder(
      ctx,
      slug,
      sessionId,
      token,
      assetId,
      'idem_q_paid_1'
    );
    await ctx.db
      .collection('orders')
      .updateOne(
        { orderId: paidOrd.orderId },
        { $set: { paymentStatus: 'PAID', status: 'processing' } }
      );

    const baseJob = {
      studioId,
      itemId: 'item_1',
      assetId,
      targetPrinterId: 'prn_wf_bw',
      printerName: 'Laser B&W',
      deviceId: 'dev_wf_01',
      colorMode: 'bw',
      paperSize: 'A4',
      sides: 'single',
      copies: 1,
      status: 'pending',
      updatedAt: new Date(),
    };
    await ctx.db.collection('print_jobs').insertMany([
      {
        ...baseJob,
        jobId: 'job_legacy_unpaid_1',
        orderId: unpaidOrd.orderId,
        filename: 'unpaid.pdf',
        createdAt: new Date(Date.now() - 10_000),
      },
      {
        ...baseJob,
        jobId: 'job_legit_paid_1',
        orderId: paidOrd.orderId,
        filename: 'paid.pdf',
        createdAt: new Date(),
      },
    ]);

    const poll = await ctx.app.inject({
      method: 'GET',
      url: '/agent/jobs/pending',
      headers: { 'x-device-token': 'dvt_wf_01' },
    });
    expect(poll.statusCode).toBe(200);
    expect(poll.json().jobs.map((j: { jobId: string }) => j.jobId)).toEqual(['job_legit_paid_1']);

    const docRes = await ctx.app.inject({
      method: 'GET',
      url: '/agent/jobs/job_legacy_unpaid_1/document',
      headers: { 'x-device-token': 'dvt_wf_01' },
    });
    expect(docRes.statusCode).toBe(403);
    expect(docRes.json().code).toBe('PAYMENT_REQUIRED_BEFORE_PRINT');

    await ctx.db
      .collection('print_jobs')
      .updateOne({ jobId: 'job_legacy_unpaid_1' }, { $set: { status: 'failed' } });
    const requeueRes = await ctx.app.inject({
      method: 'POST',
      url: `/studios/${studioId}/jobs/job_legacy_unpaid_1/requeue`,
      cookies,
    });
    expect(requeueRes.statusCode).toBe(403);
    expect(requeueRes.json().code).toBe('PAYMENT_REQUIRED_BEFORE_PRINT');
  });
});
