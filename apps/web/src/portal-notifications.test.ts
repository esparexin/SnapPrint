import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { StudioRealtimeEvent } from '@snapprint/contracts';
import { buildAlertFromRealtimeEvent, claimCrossTabNotification } from './portal-notifications.js';

const baseEvent = {
  eventId: 'evt_test_1',
  studioId: 'std_1',
  timestamp: '2026-12-19T00:00:00.000Z',
};

describe('Phase 3 Portal Real-Time Notifications & Printer Alerts', () => {
  it('builds actionable alerts for new orders, payment confirmation, and failed/stalled print jobs without falsely claiming physical printing', () => {
    const unpaidOrder = buildAlertFromRealtimeEvent({
      ...baseEvent,
      type: 'order.created',
      orderId: 'ord_1',
      orderNumber: 'ORD-101',
      paymentStatus: 'UNPAID',
      orderStatus: 'submitted',
    });
    expect(unpaidOrder?.title).toBe('New Order #ORD-101');
    expect(unpaidOrder?.message).toContain('Counter payment required');
    expect(unpaidOrder?.targetView).toBe('orders');

    const paidEvt = buildAlertFromRealtimeEvent({
      ...baseEvent,
      eventId: 'evt_2',
      type: 'order.payment_paid',
      orderId: 'ord_1',
      orderNumber: 'ORD-101',
      paymentStatus: 'PAID',
      orderStatus: 'processing',
    });
    expect(paidEvt?.title).toContain('Payment Confirmed');
    expect(paidEvt?.message).not.toContain('physically printed');

    const failedJob = buildAlertFromRealtimeEvent({
      ...baseEvent,
      eventId: 'evt_3',
      type: 'print_job.updated',
      orderId: 'ord_1',
      jobId: 'job_1',
      jobStatus: 'failed',
    });
    expect(failedJob?.severity).toBe('danger');
    expect(failedJob?.sticky).toBe(true);

    const stalledJob = buildAlertFromRealtimeEvent({
      ...baseEvent,
      eventId: 'evt_4',
      type: 'print_job.updated',
      orderId: 'ord_1',
      jobId: 'job_2',
      jobStatus: 'stalled',
    });
    expect(stalledJob?.title).toBe('Print Job Stalled');

    const completedJob: StudioRealtimeEvent = {
      ...baseEvent,
      eventId: 'evt_5',
      type: 'print_job.updated',
      orderId: 'ord_1',
      jobId: 'job_1',
      jobStatus: 'completed',
    };
    expect(buildAlertFromRealtimeEvent(completedJob)).toBeNull();
  });

  it('enables notifications across all authorized portal views and reuses single SSE + fleet store', () => {
    const portalSrc = fs.readFileSync(
      path.resolve(__dirname, '../app/components/operator-portal.tsx'),
      'utf8'
    );
    expect(portalSrc).toContain("Boolean(showStudioWorkspace && authState?.can('view_orders'))");
    expect(portalSrc).not.toContain("safeView === 'orders'");

    const notifHookSrc = fs.readFileSync(
      path.resolve(__dirname, '../app/hooks/use-studio-notifications.ts'),
      'utf8'
    );
    expect(notifHookSrc).toContain('subscribeStudioFleetStatus');
    expect(notifHookSrc).not.toContain('EventSource');
    expect(notifHookSrc).not.toContain('setInterval');
  });

  it('deduplicates notification sound/popup claims across multiple browser tabs within TTL', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
      },
    });
    try {
      expect(claimCrossTabNotification('sound:evt_1', 1000)).toBe(true);
      expect(claimCrossTabNotification('sound:evt_1', 2000)).toBe(false);
      expect(claimCrossTabNotification('sound:evt_2', 2500)).toBe(true);
      expect(claimCrossTabNotification('sound:evt_1', 40_000)).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
