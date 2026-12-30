'use client';

import React from 'react';
import { SubscriptionCategoryFilter } from '@snapprint/contracts';

export interface TierCounts {
  total: number;
  active: number;
  free: number;
  paid: number;
  expired: number;
  none: number;
}

export interface AdminSubscriptionTierCardsProps {
  counts: TierCounts;
  selectedFilter?: SubscriptionCategoryFilter;
  onSelectFilter?: (filter: SubscriptionCategoryFilter) => void;
}

const TIER_CARDS: Array<{
  label: string;
  countKey: keyof TierCounts;
  filter: SubscriptionCategoryFilter;
  color: string;
}> = [
  { label: 'Total Tenants', countKey: 'total', filter: 'all', color: '#0f172a' },
  { label: 'Free Plan Users', countKey: 'free', filter: 'free', color: '#0284c7' },
  { label: 'Paid Plan Users', countKey: 'paid', filter: 'paid', color: '#4f46e5' },
  { label: 'Not Enrolled', countKey: 'none', filter: 'none', color: '#b45309' },
  { label: 'Expired', countKey: 'expired', filter: 'expired', color: '#dc2626' },
];

export function AdminSubscriptionTierCards({
  counts,
  selectedFilter = 'all',
  onSelectFilter,
}: AdminSubscriptionTierCardsProps) {
  return (
    <section
      aria-label="Subscription Tier Metrics"
      className="admin-kpi-grid admin-kpi-grid--compact"
    >
      {TIER_CARDS.map((c) => {
        const isInteractive = Boolean(onSelectFilter);
        const isActiveFilter = c.filter !== 'all' && selectedFilter === c.filter;
        const isAllActive = c.filter === 'all' && selectedFilter === 'all';
        const isSelected = isActiveFilter || isAllActive;

        if (!isInteractive) {
          return (
            <div key={c.label} className="admin-kpi-card">
              <div className="admin-kpi-title">{c.label}</div>
              <div className="admin-kpi-value" style={{ color: c.color }}>
                {counts[c.countKey]}
              </div>
            </div>
          );
        }

        const nextFilter: SubscriptionCategoryFilter =
          c.filter === 'all' ? 'all' : selectedFilter === c.filter ? 'all' : c.filter;

        return (
          <button
            key={c.label}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onSelectFilter?.(nextFilter)}
            className={`admin-kpi-card admin-kpi-card--interactive${
              isSelected ? ' admin-kpi-card--active' : ''
            }`}
            style={{
              borderColor: isSelected ? c.color : undefined,
              boxShadow: isSelected ? `0 0 0 2px ${c.color}20` : undefined,
            }}
          >
            <div className="admin-kpi-header">
              <span className="admin-kpi-title">{c.label}</span>
              {isActiveFilter && <span className="admin-badge admin-badge--info">Filtered</span>}
            </div>
            <div className="admin-kpi-value" style={{ color: c.color }}>
              {counts[c.countKey]}
            </div>
          </button>
        );
      })}
    </section>
  );
}
