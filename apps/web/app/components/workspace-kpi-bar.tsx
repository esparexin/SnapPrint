'use client';

import React, { useEffect, useState } from 'react';
import { StudioMetricsResponse } from '@snapprint/contracts';
import { fetchStudioMetrics } from '../../src/workspace-client';

interface WorkspaceKpiBarProps {
  studioId: string;
}

export function WorkspaceKpiBar({ studioId }: WorkspaceKpiBarProps) {
  const [metrics, setMetrics] = useState<StudioMetricsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    let inFlight = false;
    let lastFetchedAt = 0;
    const KPI_POLL_INTERVAL_MS = 30_000;
    async function load() {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (inFlight) return;
      inFlight = true;
      try {
        const data = await fetchStudioMetrics(studioId);
        if (mounted) {
          setMetrics(data);
          lastFetchedAt = Date.now();
        }
      } catch {
        // Fallback silently if offline or unauthorized
      } finally {
        inFlight = false;
        if (mounted) setLoading(false);
      }
    }
    load();
    const interval = setInterval(load, KPI_POLL_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        Date.now() - lastFetchedAt >= KPI_POLL_INTERVAL_MS
      )
        load();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      mounted = false;
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [studioId]);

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
    <div role="region" aria-label="Today's Operational Summary" className="portal-kpi-grid">
      {kpis.map((kpi) => (
        <div
          key={kpi.label}
          role="status"
          aria-label={`${kpi.label}: ${kpi.val}`}
          className="portal-kpi-btn"
          style={{
            backgroundColor: kpi.bg,
            border: `1px solid ${kpi.border}`,
            borderRadius: '10px',
            padding: '10px 12px',
            minHeight: '56px',
            minWidth: 0,
            textAlign: 'center',
            cursor: 'default',
            width: '100%',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '2px',
            boxSizing: 'border-box',
          }}
        >
          <span
            style={{
              fontSize: '11px',
              fontWeight: 700,
              textTransform: 'uppercase',
              color: kpi.subColor,
              display: 'block',
              letterSpacing: '0.04em',
            }}
          >
            {kpi.label}
          </span>
          <span
            style={{
              fontSize: '18px',
              fontWeight: 800,
              color: kpi.color,
              lineHeight: 1.2,
            }}
          >
            {kpi.val}
          </span>
        </div>
      ))}
    </div>
  );
}
