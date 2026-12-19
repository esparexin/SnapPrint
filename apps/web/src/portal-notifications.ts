import { StudioRealtimeEvent } from '@snapprint/contracts';
import { OperatorView } from '../app/components/operator-portal-styles';

export type PortalAlertSeverity = 'info' | 'success' | 'danger';

export interface PortalNotificationItem {
  id: string;
  tag?: string;
  title: string;
  message: string;
  severity: PortalAlertSeverity;
  targetView: OperatorView;
  actionLabel: string;
  sticky?: boolean;
}

const CROSS_TAB_KEY = 'snapprint_portal_notif_dedup_v1';
const CROSS_TAB_TTL_MS = 30_000;

export function claimCrossTabNotification(key: string, nowMs = Date.now()): boolean {
  if (typeof window === 'undefined' || !key) return true;
  try {
    const raw = window.localStorage.getItem(CROSS_TAB_KEY);
    const entries: Record<string, number> = raw ? JSON.parse(raw) : {};
    if (typeof entries[key] === 'number' && nowMs - entries[key] < CROSS_TAB_TTL_MS) {
      return false;
    }
    const next: Record<string, number> = {};
    for (const [k, ts] of Object.entries(entries)) {
      if (typeof ts === 'number' && nowMs - ts < CROSS_TAB_TTL_MS) next[k] = ts;
    }
    next[key] = nowMs;
    window.localStorage.setItem(CROSS_TAB_KEY, JSON.stringify(next));
  } catch {
    // Allow local alert if storage is disabled/unavailable
  }
  return true;
}

export function buildAlertFromRealtimeEvent(
  evt: StudioRealtimeEvent
): PortalNotificationItem | null {
  if (evt.type === 'order.created') {
    const num = evt.orderNumber ? `#${evt.orderNumber}` : 'New Order';
    const paid = evt.paymentStatus === 'PAID';
    return {
      id: evt.eventId,
      title: `New Order ${num}`,
      message: paid
        ? 'Paid online — queued for print dispatch.'
        : 'Counter payment required before printing.',
      severity: 'info',
      targetView: 'orders',
      actionLabel: 'View Orders',
    };
  }
  if (evt.type === 'order.payment_paid') {
    const num = evt.orderNumber ? `#${evt.orderNumber}` : 'Order';
    return {
      id: evt.eventId,
      title: `Payment Confirmed · ${num}`,
      message: 'Payment recorded — ready for printer spooling.',
      severity: 'success',
      targetView: 'orders',
      actionLabel: 'View Orders',
    };
  }
  if (
    evt.type === 'print_job.updated' &&
    (evt.jobStatus === 'failed' || evt.jobStatus === 'stalled')
  ) {
    const isFailed = evt.jobStatus === 'failed';
    return {
      id: evt.eventId,
      title: isFailed ? 'Print Job Failed' : 'Print Job Stalled',
      message: `${evt.orderNumber ? `Order #${evt.orderNumber}` : 'A print job'} requires attention in Print Queue.`,
      severity: 'danger',
      targetView: 'orders',
      actionLabel: 'Check Queue',
      sticky: true,
    };
  }
  return null;
}

export function showForegroundBrowserNotification(item: PortalNotificationItem): void {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
  if (Notification.permission !== 'granted' || !document.hidden) return;
  const tag = item.tag ?? item.id;
  if (!claimCrossTabNotification(`notif:${tag}`)) return;
  try {
    new Notification(item.title, {
      body: item.message,
      tag,
      icon: '/favicon/favicon-192.png',
    });
  } catch {
    // Ignore restricted notification environments (e.g. mobile Safari without SW)
  }
}
