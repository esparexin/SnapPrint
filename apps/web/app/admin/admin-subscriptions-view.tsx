'use client';

import React from 'react';
import { PlatformStudioItem } from '@snapprint/contracts';
import { FormAlert } from '../components/form';
import { AdminSubscriptionNotifyModals } from './admin-subscription-notify-modals';
import { SUBSCRIPTION_COLUMNS } from './admin-subscription-helpers';
import { AdminSubscriptionTierCards } from './admin-subscription-tier-cards';
import { AdminSubscriptionsTableRow } from './admin-subscriptions-table-row';
import { adminTableStyles } from './admin-table-styles';
import { useAdminSubscriptions } from './use-admin-subscriptions';

export interface AdminSubscriptionsViewProps {
  studios: PlatformStudioItem[];
  loading: boolean;
  onInspect: (studio: PlatformStudioItem) => void;
  onManageSubscription: (studio: PlatformStudioItem) => void;
}

export function AdminSubscriptionsView({
  studios,
  loading,
  onInspect,
  onManageSubscription,
}: AdminSubscriptionsViewProps) {
  const s = useAdminSubscriptions(studios);

  return (
    <div>
      <AdminSubscriptionTierCards counts={s.counts} />
      <section aria-label="Tenant Subscriptions" className="admin-card">
        <div className="admin-card-header">
          <div>
            <h2 className="admin-card-title">Tenant Subscriptions</h2>
            <p className="admin-card-subtext">
              Plan enrollment, expiry tracking, and subscription notifications
            </p>
          </div>
          <div className="admin-filter-row">
            <input
              type="search"
              aria-label="Filter subscriptions by studio name or slug"
              placeholder="Filter by studio name or slug..."
              value={s.query}
              onChange={(e) => s.setQuery(e.target.value)}
              className="sp-control sp-control--compact"
              style={{ flex: '1 1 200px', minWidth: '180px' }}
            />
            <select
              aria-label="Filter subscriptions by plan category"
              value={s.planFilter}
              onChange={(e) => s.setPlanFilter(e.target.value)}
              className="sp-control sp-control--compact sp-select"
              style={{ width: 'auto' }}
            >
              <option value="all">All Tenants ({s.counts.total})</option>
              <option value="free">Free Plan Users ({s.counts.free})</option>
              <option value="paid">Paid Plan Users ({s.counts.paid})</option>
              <option value="none">Not Enrolled ({s.counts.none})</option>
              <option value="expired">Expired ({s.counts.expired})</option>
            </select>
          </div>
        </div>
        <FormAlert
          variant="error"
          message={s.notifyError}
          onDismiss={s.clearNotifyError}
          style={{ margin: '0.75rem 1.25rem 0' }}
        />
        <FormAlert
          variant="success"
          message={s.notifyMsg}
          style={{ margin: '0.75rem 1.25rem 0' }}
        />
        <div className="admin-table-wrap">
          <table style={adminTableStyles.table}>
            <thead style={adminTableStyles.thead}>
              <tr>
                {SUBSCRIPTION_COLUMNS.map((col) => {
                  const isCurrent = s.sortCol === col.key;
                  const icon = isCurrent ? (s.sortDir === 'asc' ? '▲' : '▼') : '↕';
                  return (
                    <th
                      key={col.key}
                      style={{ ...adminTableStyles.th, cursor: 'pointer', userSelect: 'none' }}
                      onClick={() => s.handleSort(col.key)}
                      title={`Sort by ${col.label}`}
                    >
                      <span
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                      >
                        {col.label}
                        <span
                          style={{ fontSize: '0.7rem', color: isCurrent ? '#0284c7' : '#94a3b8' }}
                        >
                          {icon}
                        </span>
                      </span>
                    </th>
                  );
                })}
                <th style={adminTableStyles.thRight}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} style={adminTableStyles.emptyCell}>
                    Loading subscriptions...
                  </td>
                </tr>
              ) : s.sorted.length === 0 ? (
                <tr>
                  <td colSpan={7} style={adminTableStyles.emptyCell}>
                    No subscriptions matching filters.
                  </td>
                </tr>
              ) : (
                s.sorted.map((studio) => (
                  <AdminSubscriptionsTableRow
                    key={studio.id}
                    studio={studio}
                    plans={s.plans}
                    onInspect={onInspect}
                    onManageSubscription={onManageSubscription}
                    onNotify={s.handleNotify}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
      <AdminSubscriptionNotifyModals
        pendingStudio={s.pendingNotifyStudio}
        notifying={s.notifying}
        notifyError={s.notifyError}
        onConfirmNotify={s.confirmNotify}
        onCancelNotify={s.cancelNotify}
        onClearError={s.clearNotifyError}
      />
    </div>
  );
}
