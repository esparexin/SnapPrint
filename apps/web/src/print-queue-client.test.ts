import { describe, expect, it, vi } from 'vitest';
import {
  fetchStudioPrintJobs,
  getStudioEventsUrl,
  requeueStudioPrintJob,
} from './print-queue-client.js';
import {
  isSoundAlertsMuted,
  playNewOrderBeep,
  playPrintExecutedBeep,
  setSoundAlertsMuted,
} from './sound-alerts.js';

describe('print-queue-client & sound-alerts', () => {
  it('fetches and validates studio print jobs with query params', async () => {
    const now = new Date().toISOString();
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          jobs: [
            {
              jobId: 'job_101',
              studioId: 'std_1',
              orderId: 'ord_1234567890123456',
              orderNumber: 'ORD-101',
              customerName: 'Karthik',
              paymentStatus: 'PAID',
              orderStatus: 'processing',
              itemId: 'item_1',
              assetId: 'ast_1',
              targetPrinterId: 'prn_1',
              printerName: 'Canon LBP2900',
              colorMode: 'bw',
              paperSize: 'A4',
              sides: 'single',
              copies: 1,
              filename: 'File.pdf',
              status: 'processing',
              createdAt: now,
              updatedAt: now,
            },
          ],
          totalCount: 1,
          limit: 25,
          skip: 0,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const res = await fetchStudioPrintJobs('std_1', { status: 'active', limit: 25 }, fetchMock);
    expect(res.totalCount).toBe(1);
    expect(res.jobs[0].orderNumber).toBe('ORD-101');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl] = fetchMock.mock.calls[0] as [string];
    expect(calledUrl).toContain('/studios/std_1/jobs?status=active&limit=25');
  });

  it('requeues a print job and builds studio events SSE URL', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true, jobId: 'job_101', status: 'pending' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    const res = await requeueStudioPrintJob('std_1', 'job_101', fetchMock);
    expect(res).toEqual({ success: true, jobId: 'job_101', status: 'pending' });
    expect(getStudioEventsUrl('std_1')).toContain('/studios/std_1/events');
  });

  it('safely handles sound alerts in non-browser environments', () => {
    expect(isSoundAlertsMuted()).toBe(false);
    expect(() => setSoundAlertsMuted(true)).not.toThrow();
    expect(() => playNewOrderBeep()).not.toThrow();
    expect(() => playPrintExecutedBeep()).not.toThrow();
  });
});
