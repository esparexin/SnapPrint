'use client';

import React from 'react';
import { PlatformStudioItem, SubscriptionCategoryFilter } from '@snapprint/contracts';
import { FormAlert } from '../components/form';
import { SortIcon } from './admin-icons';
import { AdminSearchInput } from './admin-search-input';
import { AdminSubscriptionNotifyModals } from './admin-subscription-notify-modals';
import { SUBSCRIPTION_COLUMNS } from './admin-subscription-helpers';
import { AdminSubscriptionTierCards } from './admin-subscription-tier-cards';
import { AdminSubscriptionsTableRow } from './admin-subscriptions-table-row';
import { AdminTablePagination } from './admin-table-pagination';
import { useAdminSubscriptions } from './use-admin-subscriptions';

export interface AdminSubscriptionsViewProps {
  studios?: PlatformStudioItem[];
  loading?: boolean;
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
  const isLoading = loading ?? s.loading;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <AdminSubscriptionTierCards
        counts={s.counts}
        selectedFilter={s.planFilter}
        onSelectFilter={s.setPlanFilter}
      />
      <section aria-label="Tenant Subscriptions" className="admin-card">
        <div className="admin-card-header">
          <div className="admin-card-heading">
            <h2 className="admin-card-title">Tenant Subscriptions</h2>
            <p className="admin-card-subtext">
              Plan enrollment, expiry tracking, and subscription notifications
            </p>
          </div>
          <div className="admin-filter-row">
            <AdminSearchInput
              ariaLabel="Filter subscriptions by studio name or slug"
              placeholder="Filter by studio name or slug..."
              value={s.query}
              onChange={s.setQuery}
            />
            <select
              aria-label="Filter subscriptions by plan category"
              value={s.planFilter}
              onChange={(e) => s.setPlanFilter(e.target.value as SubscriptionCategoryFilter)}
              className="sp-control sp-control--compact sp-select admin-filter-select"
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
          message={s.notifyError ?? s.error}
          onDismiss={s.clearNotifyError}
          style={{ margin: '0.75rem 1.125rem 0' }}
        />
        <FormAlert
          variant="success"
          message={s.notifyMsg}
          style={{ margin: '0.75rem 1.125rem 0' }}
        />
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                {SUBSCRIPTION_COLUMNS.map((col) => {
                  const active = s.sortCol === col.key;
                  const dir = active ? (s.sortDir === 'asc' ? 'ascending' : 'descending') : 'none';
                  return (
                    <th key={col.key} scope="col" className="admin-th" aria-sort={dir}>
                      <button
                        type="button"
                        onClick={() => s.handleSort(col.key)}
                        aria-label={`Sort by ${col.label}`}
                        className="admin-sort-btn"
                      >
                        <span>{col.label}</span>
                        <SortIcon direction={active ? s.sortDir : null} />
                      </button>
                    </th>
                  );
                })}
                <th scope="col" className="admin-th admin-th--right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {(isLoading && s.sorted.length === 0) || s.sorted.length === 0 ? (
                <tr>
                  <td colSpan={7} className="admin-empty-cell">
                    {isLoading && s.sorted.length === 0
                      ? 'Loading subscriptions...'
                      : 'No subscriptions matching filters.'}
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
        {studios === undefined && (
          <AdminTablePagination
            currentPage={s.page}
            totalPages={s.totalPages}
            totalItems={s.total}
            itemLabel="tenants"
            onPageChange={s.setPage}
          />
        )}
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
