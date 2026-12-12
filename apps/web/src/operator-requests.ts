import { StudioRealtimeEvent } from '@snapprint/contracts';
import { authenticatedRequestKey, browserRequests, RequestKey } from './request-store';

export type OperatorResource =
  | 'orders'
  | 'jobs'
  | 'metrics'
  | 'fleet'
  | 'preview'
  | 'paper-sizes'
  | 'studio';

export function operatorRequestKey(
  studioId: string,
  resource: OperatorResource,
  ...query: RequestKey
) {
  return authenticatedRequestKey('operator', studioId, resource, ...query);
}

export const ORDER_POLL_MS = 15_000;
export const STUDIO_RECONCILE_MS = 30_000;

const eventResources = {
  connected: ['orders', 'jobs', 'metrics', 'fleet'],
  'order.created': ['orders', 'metrics'],
  'order.payment_paid': ['orders', 'jobs', 'metrics'],
  'order.status_changed': ['orders', 'jobs', 'metrics'],
  'print_job.updated': ['jobs'],
  'printer.status_changed': ['fleet'],
} as const satisfies Record<StudioRealtimeEvent['type'], readonly OperatorResource[]>;

export function invalidateStudioEvent(
  studioId: string,
  type: StudioRealtimeEvent['type'],
  orderId?: string
) {
  for (const resource of eventResources[type]) {
    browserRequests.invalidate(operatorRequestKey(studioId, resource));
  }
  if (type === 'connected' || (type === 'order.status_changed' && orderId)) {
    const scope = orderId
      ? operatorRequestKey(studioId, 'preview', orderId)
      : operatorRequestKey(studioId, 'preview');
    browserRequests.invalidate(scope, true);
  }
}

export function invalidateOperatorMutation(scope: RequestKey, ...resources: OperatorResource[]) {
  for (const resource of resources) browserRequests.invalidate([...scope.slice(0, 4), resource]);
}
