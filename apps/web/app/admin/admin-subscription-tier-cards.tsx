'use client';

import React from 'react';

export interface TierCounts {
  total: number;
  active: number;
  free: number;
  paid: number;
  expired: number;
  none: number;
}

export function AdminSubscriptionTierCards({ counts }: { counts: TierCounts }) {
  const cards = [
    { label: 'Total Tenants', value: counts.total, color: '#0f172a' },
    { label: 'Free Plan Users', value: counts.free, color: '#0284c7' },
    { label: 'Paid Plan Users', value: counts.paid, color: '#4f46e5' },
    { label: 'Not Enrolled', value: counts.none, color: '#b45309' },
    { label: 'Expired', value: counts.expired, color: '#dc2626' },
  ];

  return (
    <div className="admin-kpi-grid admin-kpi-grid--compact">
      {cards.map((c) => (
        <div key={c.label} className="admin-kpi-card">
          <div className="admin-kpi-title">{c.label}</div>
          <div className="admin-kpi-value" style={{ color: c.color }}>
            {c.value}
          </div>
        </div>
      ))}
    </div>
  );
}
