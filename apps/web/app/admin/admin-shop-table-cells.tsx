'use client';

import React from 'react';
import { PlatformStudioItem } from '@snapprint/contracts';
import { formatDaysRemaining, formatPlanLabel } from './admin-subscription-helpers';

export function AdminShopTableSubscriptionCell({
  subscription,
}: {
  subscription?: PlatformStudioItem['subscription'];
}) {
  if (!subscription) {
    return <span className="admin-badge admin-badge--neutral">Not Enrolled</span>;
  }

  const isSubActive = subscription.status === 'active';
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
        <span
          className={`admin-badge ${isSubActive ? 'admin-badge--success' : 'admin-badge--danger'}`}
        >
          {isSubActive ? 'Active' : 'Expired'}
        </span>
        <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#334155' }}>
          {formatPlanLabel(subscription.plan)}
        </span>
      </div>
      <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
        {formatDaysRemaining(subscription.expiresAt, isSubActive)}
      </span>
    </div>
  );
}

export function AdminShopTablePrintersCell({
  printerCount,
  payment,
}: {
  printerCount?: number;
  payment?: PlatformStudioItem['payment'];
}) {
  const count = printerCount ?? 0;
  return (
    <div
      style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', alignItems: 'flex-start' }}
    >
      <span className="admin-badge admin-badge--neutral">
        {count} {count === 1 ? 'Printer' : 'Printers'}
      </span>
      <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap' }}>
        {payment?.enableCounterPayment !== false && (
          <span className="admin-badge admin-badge--success">Counter</span>
        )}
        {payment?.enableOnlinePayment && (
          <span className="admin-badge admin-badge--info">Online</span>
        )}
      </div>
    </div>
  );
}

export { AdminShopTableActionsCell } from './admin-shop-table-actions';
