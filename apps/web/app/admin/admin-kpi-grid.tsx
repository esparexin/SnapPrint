'use client';

import React from 'react';
import { PlatformDirectoryStatusFilter, PlatformMetricsResponse } from '@snapprint/contracts';

export interface AdminKpiGridProps {
  metrics: PlatformMetricsResponse | null;
  loading: boolean;
  selectedFilter?: string;
  onSelectFilter?: (filter: PlatformDirectoryStatusFilter | 'all') => void;
}

export function AdminKpiGrid({
  metrics,
  loading,
  selectedFilter = 'all',
  onSelectFilter,
}: AdminKpiGridProps) {
  if (loading && !metrics) {
    return (
      <div className="admin-kpi-grid">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            style={{
              height: '4.5rem',
              backgroundColor: '#e2e8f0',
              borderRadius: '0.625rem',
              opacity: 0.6,
            }}
          />
        ))}
      </div>
    );
  }

  const formatCurrency = (minor: number) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(minor / 100);

  const cards: Array<{
    title: string;
    value: string | number;
    subtext: string;
    accentColor: string;
    filter?: PlatformDirectoryStatusFilter | 'all';
  }> = [
    {
      title: 'Total Studios',
      value: metrics?.totalStudios ?? 0,
      subtext: `${metrics?.activeStudios ?? 0} active`,
      accentColor: '#0284c7',
      filter: 'all',
    },
    {
      title: 'Pending Onboarding',
      value: metrics?.onboardingStudios ?? 0,
      subtext: 'Awaiting setup or review',
      accentColor: '#b45309',
      filter: 'pending_onboarding',
    },
    {
      title: 'Suspended Studios',
      value: metrics?.suspendedStudios ?? 0,
      subtext: 'Halted for compliance',
      accentColor: (metrics?.suspendedStudios ?? 0) > 0 ? '#dc2626' : '#475569',
      filter: 'suspended',
    },
    {
      title: 'Total GMV Volume',
      value: formatCurrency(metrics?.totalPaidVolumeMinor ?? 0),
      subtext: `${metrics?.totalOrdersCount ?? 0} total orders`,
      accentColor: '#047857',
    },
  ];

  return (
    <section aria-label="Overview Metrics" className="admin-kpi-grid">
      {cards.map((card) => {
        const isInteractive = Boolean(card.filter && onSelectFilter);
        const isActiveFilter = Boolean(
          card.filter && card.filter !== 'all' && selectedFilter === card.filter
        );
        const isAllResetActive = card.filter === 'all' && selectedFilter === 'all';
        const isSelected = isActiveFilter || isAllResetActive;

        if (!isInteractive || !card.filter) {
          return (
            <div key={card.title} className="admin-kpi-card">
              <div className="admin-kpi-header">
                <span className="admin-kpi-title">{card.title}</span>
              </div>
              <div className="admin-kpi-value">{card.value}</div>
              <p className="admin-kpi-subtext">{card.subtext}</p>
            </div>
          );
        }

        const targetFilter: PlatformDirectoryStatusFilter | 'all' =
          card.filter === 'all' ? 'all' : selectedFilter === card.filter ? 'all' : card.filter;

        return (
          <button
            key={card.title}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onSelectFilter?.(targetFilter)}
            className={`admin-kpi-card admin-kpi-card--interactive${
              isSelected ? ' admin-kpi-card--active' : ''
            }`}
            style={{
              borderColor: isSelected ? card.accentColor : undefined,
              boxShadow: isSelected ? `0 0 0 2px ${card.accentColor}20` : undefined,
            }}
          >
            <div className="admin-kpi-header">
              <span className="admin-kpi-title">{card.title}</span>
              {isActiveFilter && <span className="admin-badge admin-badge--info">Filtered</span>}
            </div>
            <div className="admin-kpi-value">{card.value}</div>
            <p className="admin-kpi-subtext">{card.subtext}</p>
          </button>
        );
      })}
    </section>
  );
}
