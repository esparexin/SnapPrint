import { expect, it } from 'vitest';
import { OrderListQuerySchema } from './document-print.js';
import { StudioDevicesResponseSchema, StudioPrintersResponseSchema } from './operator-fleet.js';
import { StudioRealtimeEventTypeSchema } from './print-queue.js';

it('validates the default Operator Orders filter and coerces wire pagination', () => {
  expect(OrderListQuerySchema.parse({ status: 'open', limit: '20', skip: '0' })).toEqual({
    status: 'open',
    limit: 20,
    skip: 0,
  });
  expect(OrderListQuerySchema.safeParse({ status: 'all' }).success).toBe(false);
});

it('accepts a fleet without optional allowance fields and rejects drift in the device shape', () => {
  expect(
    StudioPrintersResponseSchema.parse({
      printers: [],
      allowance: { registeredCount: 0, activeCount: 0, isLimitReached: false },
    })
  ).toEqual({
    printers: [],
    allowance: { registeredCount: 0, activeCount: 0, isLimitReached: false },
  });
  expect(StudioDevicesResponseSchema.safeParse({ devices: [{ status: 'broken' }] }).success).toBe(
    false
  );
  expect(StudioRealtimeEventTypeSchema.safeParse('print_job.updated').success).toBe(true);
});
