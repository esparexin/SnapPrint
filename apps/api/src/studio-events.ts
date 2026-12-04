import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { StudioRealtimeEvent, StudioRealtimeEventSchema } from '@snapprint/contracts';

const emitter = new EventEmitter();
emitter.setMaxListeners(200);

export type StudioRealtimeEventInput = Omit<StudioRealtimeEvent, 'eventId' | 'timestamp'>;

function channelForStudio(studioId: string): string {
  return `studio:${studioId}`;
}

export function emitStudioEvent(input: StudioRealtimeEventInput): StudioRealtimeEvent | null {
  const parsed = StudioRealtimeEventSchema.safeParse({
    ...input,
    eventId: `evt_${Date.now()}_${randomUUID().slice(0, 8)}`,
    timestamp: new Date().toISOString(),
  });
  if (!parsed.success) return null;
  emitter.emit(channelForStudio(parsed.data.studioId), parsed.data);
  return parsed.data;
}

export function subscribeStudioEvents(
  studioId: string,
  listener: (event: StudioRealtimeEvent) => void
): () => void {
  const channel = channelForStudio(studioId);
  emitter.on(channel, listener);
  return () => {
    emitter.off(channel, listener);
  };
}

export function emitClaimedJobEvents(
  studioId: string,
  jobs: ReadonlyArray<{ orderId: string; jobId: string; status: StudioRealtimeEvent['jobStatus'] }>
): void {
  for (const j of jobs) {
    emitStudioEvent({
      type: 'print_job.updated',
      studioId,
      orderId: j.orderId,
      jobId: j.jobId,
      jobStatus: j.status,
    });
  }
}

export function emitOrderCreatedEvent(order: {
  studioId: string;
  orderId: string;
  orderNumber: string;
  paymentStatus?: StudioRealtimeEvent['paymentStatus'];
  status: StudioRealtimeEvent['orderStatus'];
}): void {
  emitStudioEvent({
    type: 'order.created',
    studioId: order.studioId,
    orderId: order.orderId,
    orderNumber: order.orderNumber,
    paymentStatus: order.paymentStatus ?? 'UNPAID',
    orderStatus: order.status,
  });
}

export function emitJobStatusUpdateEvents(
  studioId: string,
  orderId: string,
  jobId: string,
  jobStatus: StudioRealtimeEvent['jobStatus'],
  orderReady?: boolean
): void {
  if (orderReady) {
    emitStudioEvent({
      type: 'order.status_changed',
      studioId,
      orderId,
      orderStatus: 'ready',
    });
  }
  emitStudioEvent({ type: 'print_job.updated', studioId, orderId, jobId, jobStatus });
}
