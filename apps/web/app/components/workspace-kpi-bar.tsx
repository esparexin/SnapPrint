'use client';

import React from 'react';
import { useStudioKpis } from '../hooks/use-studio-kpis';

interface WorkspaceKpiBarProps {
  studioId: string;
  className?: string;
}

export function WorkspaceKpiBar({ studioId, className }: WorkspaceKpiBarProps) {
  const { metrics, loading } = useStudioKpis(studioId);

  const ordersCount = metrics?.todayOrdersCount ?? 0;
  const cashTotal = ((metrics?.todayPaidCollectionsMinor ?? 0) / 100).toFixed(0);
  const pendingCount = metrics?.pendingOrdersCount ?? 0;
  const totalPages = (metrics?.printVolume?.bwPages ?? 0) + (metrics?.printVolume?.colorPages ?? 0);

  const kpis = [
    {
      label: 'Orders',
      val: loading ? '…' : ordersCount,
      bg: '#f8fafc',
      border: '#e2e8f0',
      color: '#0f172a',
      subColor: '#64748b',
    },
    {
      label: 'Cash',
      val: loading ? '…' : `₹${cashTotal}`,
      bg: '#f0fdf4',
      border: '#bbf7d0',
      color: '#166534',
      subColor: '#15803d',
    },
    {
      label: 'Pending',
      val: loading ? '…' : pendingCount,
      bg: pendingCount > 0 ? '#fffbeb' : '#f8fafc',
      border: pendingCount > 0 ? '#fde68a' : '#e2e8f0',
      color: pendingCount > 0 ? '#b45309' : '#0f172a',
      subColor: pendingCount > 0 ? '#b45309' : '#64748b',
    },
    {
      label: 'Pages',
      val: loading ? '…' : totalPages,
      bg: '#f8fafc',
      border: '#e2e8f0',
      color: '#0f172a',
      subColor: '#64748b',
    },
  ];

  return (
    <div
      role="region"
      aria-label="Today's Operational Summary"
      className={className ? `portal-kpi-grid ${className}` : 'portal-kpi-grid'}
    >
      {kpis.map((kpi) => (
        <div
          key={kpi.label}
          role="status"
          aria-label={`${kpi.label}: ${kpi.val}`}
          className="portal-kpi-btn"
          style={{
            backgroundColor: kpi.bg,
            border: `1px solid ${kpi.border}`,
            color: kpi.color,
          }}
        >
          <span className="portal-kpi-label" style={{ color: kpi.subColor }}>
            {kpi.label}
          </span>
          <span className="portal-kpi-value" style={{ color: kpi.color }}>
            {kpi.val}
          </span>
        </div>
      ))}
    </div>
  );
}
