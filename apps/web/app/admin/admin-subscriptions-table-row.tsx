'use client';

import React from 'react';
import { PlatformStudioItem, SubscriptionPlanDefinition } from '@snapprint/contracts';
import {
  formatDaysRemaining,
  formatPlanCategory,
  formatPlanLabel,
  getSubscriptionStatusLabel,
  SubscriptionBadgeState,
} from './admin-subscription-helpers';
import { adminTableStyles } from './admin-table-styles';

export function AdminSubscriptionsTableRow({
  studio,
  plans,
  onInspect,
  onManageSubscription,
  onNotify,
}: {
  studio: PlatformStudioItem;
  plans?: SubscriptionPlanDefinition[];
  onInspect: (studio: PlatformStudioItem) => void;
  onManageSubscription: (studio: PlatformStudioItem) => void;
  onNotify?: (studio: PlatformStudioItem) => void;
}) {
  const sub = studio.subscription;
  const badgeState: SubscriptionBadgeState = !sub
    ? 'none'
    : sub.status === 'active'
      ? 'active'
      : 'expired';
  const statusLabel = getSubscriptionStatusLabel(sub);
  const isEnrolled = Boolean(sub);
  const category = formatPlanCategory(sub?.plan);

  return (
    <tr
      style={{ borderBottom: '1px solid #f1f5f9', cursor: 'pointer' }}
      onClick={() => onInspect(studio)}
    >
      <td style={adminTableStyles.tdBold}>{studio.name}</td>
      <td style={adminTableStyles.td}>
        <span
          className={`admin-badge ${
            category === 'free'
              ? 'admin-badge--info'
              : category === 'paid'
                ? 'admin-badge--purple'
                : 'admin-badge--neutral'
          }`}
        >
          {category === 'free' ? 'Free Plan' : category === 'paid' ? 'Paid Plan' : 'Not Enrolled'}
        </span>
      </td>
      <td style={adminTableStyles.td}>
        {isEnrolled ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0.2rem',
              alignItems: 'flex-start',
            }}
          >
            <span style={{ fontWeight: 600, color: '#0f172a' }}>
              {formatPlanLabel(sub?.plan, plans)}
            </span>
            <span
              className={`admin-badge ${
                badgeState === 'active' ? 'admin-badge--success' : 'admin-badge--danger'
              }`}
            >
              {statusLabel}
            </span>
          </div>
        ) : (
          <span style={{ color: '#94a3b8' }}>None</span>
        )}
      </td>
      <td style={adminTableStyles.tdMuted}>
        {sub?.startsAt ? new Date(sub.startsAt).toLocaleDateString() : '—'}
      </td>
      <td style={adminTableStyles.tdMuted}>
        {sub?.expiresAt ? new Date(sub.expiresAt).toLocaleDateString() : '—'}
      </td>
      <td style={adminTableStyles.tdMuted}>
        {formatDaysRemaining(sub?.expiresAt, badgeState === 'active')}
      </td>
      <td style={adminTableStyles.tdRight} onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: 'inline-flex',
            gap: '0.35rem',
            alignItems: 'center',
            justifyContent: 'flex-end',
            flexWrap: 'wrap',
          }}
        >
          <button
            type="button"
            onClick={() => onManageSubscription(studio)}
            className={`admin-btn admin-btn--sm ${
              isEnrolled ? 'admin-btn--info' : 'admin-btn--primary'
            }`}
          >
            {isEnrolled ? 'Manage Plan' : 'Assign Plan'}
          </button>
          {onNotify && isEnrolled && (
            <button
              type="button"
              onClick={() => onNotify(studio)}
              title="Queue subscription notice email"
              className="admin-btn admin-btn--sm admin-btn--secondary"
            >
              Email
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}
