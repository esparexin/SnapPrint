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
    <tr className="admin-table-row--clickable" onClick={() => onInspect(studio)}>
      <td className="admin-td admin-td--bold">{studio.name}</td>
      <td className="admin-td">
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
      <td className="admin-td">
        {isEnrolled ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0.2rem',
              alignItems: 'flex-start',
            }}
          >
            <span style={{ fontWeight: 600, color: 'var(--color-text)' }}>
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
          <span className="admin-td--muted">None</span>
        )}
      </td>
      <td className="admin-td admin-td--muted">
        {sub?.startsAt ? new Date(sub.startsAt).toLocaleDateString() : '—'}
      </td>
      <td className="admin-td admin-td--muted">
        {sub?.expiresAt ? new Date(sub.expiresAt).toLocaleDateString() : '—'}
      </td>
      <td className="admin-td admin-td--muted">
        {formatDaysRemaining(sub?.expiresAt, badgeState === 'active')}
      </td>
      <td className="admin-td admin-td--right" onClick={(e) => e.stopPropagation()}>
        <div className="admin-row-actions">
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
              aria-label={`Send subscription email to ${studio.name}`}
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
