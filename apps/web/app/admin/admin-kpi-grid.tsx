'use client';

import React from 'react';
import { PlatformMetricsResponse, StudioStatus } from '@snapprint/contracts';

export interface AdminKpiGridProps {
  metrics: PlatformMetricsResponse | null;
  loading: boolean;
  selectedFilter?: string;
  onSelectFilter?: (filter: StudioStatus | 'all') => void;
}

export function AdminKpiGrid({
  metrics,
  loading,
  selectedFilter,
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
    filter?: StudioStatus | 'all';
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
      filter: 'onboarding',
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
        const isClickable = Boolean(card.filter && onSelectFilter);
        const isSelected = Boolean(card.filter && selectedFilter === card.filter);
        return (
          <div
            key={card.title}
            role={isClickable ? 'button' : undefined}
            tabIndex={isClickable ? 0 : undefined}
            aria-pressed={isClickable ? isSelected : undefined}
            onClick={() => {
              if (isClickable && card.filter) onSelectFilter?.(card.filter);
            }}
            onKeyDown={(e) => {
              if (isClickable && card.filter && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                onSelectFilter?.(card.filter);
              }
            }}
            className={`admin-kpi-card${isClickable ? ' admin-kpi-card--interactive' : ''}`}
            style={{
              borderColor: isSelected ? card.accentColor : undefined,
              boxShadow: isSelected ? `0 0 0 2px ${card.accentColor}20` : undefined,
            }}
          >
            <div className="admin-kpi-header">
              <span className="admin-kpi-title">{card.title}</span>
              {isSelected && <span className="admin-badge admin-badge--info">Filtered</span>}
            </div>
            <div className="admin-kpi-value">{card.value}</div>
            <p className="admin-kpi-subtext">{card.subtext}</p>
          </div>
        );
      })}
    </section>
  );
}
