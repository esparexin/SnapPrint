'use client';

import React from 'react';
import { PlatformStudioDetailsResponse } from '@snapprint/contracts';
import { AdminTenantPrintVolumeCard } from './admin-tenant-print-volume-card';

interface AdminTenantStatsSectionProps {
  subscription?: PlatformStudioDetailsResponse['subscription'];
  printStats?: PlatformStudioDetailsResponse['printStats'];
  onOverrideSubscription?: () => void;
}

const PLAN_LABELS: Record<string, string> = {
  free: 'Free Trial (30 Days)',
  quarterly: 'Quarterly Plan (90 Days)',
  half_yearly: 'Half-Yearly Plan (180 Days)',
  yearly: 'Yearly Plan (365 Days)',
};

const cardStyle: React.CSSProperties = {
  padding: '0.875rem',
  backgroundColor: '#f8fafc',
  border: '1px solid #e2e8f0',
  borderRadius: '0.5rem',
  fontSize: '0.8125rem',
};

export function AdminTenantStatsSection({
  subscription,
  printStats,
  onOverrideSubscription,
}: AdminTenantStatsSectionProps) {
  const isSubActive = subscription?.status === 'active';
  const planName = subscription?.plan
    ? PLAN_LABELS[subscription.plan] || subscription.plan
    : 'No Plan Assigned';

  let countdown = '';
  if (subscription?.expiresAt) {
    const diff = new Date(subscription.expiresAt).getTime() - Date.now();
    const days = Math.ceil(diff / (1000 * 60 * 60 * 24));
    countdown = isSubActive
      ? days > 0
        ? `(${days} days remaining)`
        : '(expires today)'
      : `(${Math.abs(days)} days ago)`;
  }

  const expiresText = subscription?.expiresAt
    ? new Date(subscription.expiresAt).toLocaleDateString('en-IN', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : null;

  const expiryLabel = expiresText
    ? `${isSubActive ? 'Expires' : 'Expired'}: ${expiresText} ${countdown}`
    : 'No active expiry date';

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: '0.75rem',
      }}
    >
      <div style={cardStyle}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '0.5rem',
            gap: '0.5rem',
          }}
        >
          <span style={{ fontWeight: 600, color: '#334155' }}>Subscription Status</span>
          <span
            className={`admin-badge ${
              subscription
                ? isSubActive
                  ? 'admin-badge--success'
                  : 'admin-badge--danger'
                : 'admin-badge--neutral'
            }`}
          >
            {subscription ? (isSubActive ? 'Active' : 'Expired') : 'Not Enrolled'}
          </span>
        </div>
        <div style={{ fontWeight: 600, color: '#0f172a', fontSize: '0.875rem' }}>{planName}</div>
        <div style={{ color: '#64748b', fontSize: '0.75rem', marginTop: '0.25rem' }}>
          {expiryLabel}
        </div>
        {onOverrideSubscription && (
          <button
            type="button"
            onClick={onOverrideSubscription}
            className="admin-btn admin-btn--sm admin-btn--info"
            style={{ marginTop: '0.625rem' }}
          >
            Extend or Override Plan
          </button>
        )}
      </div>

      <AdminTenantPrintVolumeCard printStats={printStats} />
    </div>
  );
}
