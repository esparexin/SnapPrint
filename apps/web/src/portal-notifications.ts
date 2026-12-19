import { StudioRealtimeEvent } from '@snapprint/contracts';
import { OperatorView } from '../app/components/operator-portal-styles';

export type PortalAlertSeverity = 'info' | 'success' | 'danger';

export interface PortalNotificationItem {
  id: string;
  title: string;
  message: string;
  severity: PortalAlertSeverity;
  targetView: OperatorView;
  actionLabel: string;
  sticky?: boolean;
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
  try {
    new Notification(item.title, {
      body: item.message,
      tag: item.id,
      icon: '/favicon/favicon-192.png',
    });
  } catch {
    // Ignore restricted notification environments (e.g. mobile Safari without SW)
  }
}
