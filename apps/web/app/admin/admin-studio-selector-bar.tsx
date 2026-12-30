'use client';

import React from 'react';
import { PlatformStudioOption } from '@snapprint/contracts';
import { SelectField } from '../components/form';

interface AdminStudioSelectorBarProps {
  studios: PlatformStudioOption[];
  selectedStudioId: string;
  subTab: 'config' | 'reports';
  loading: boolean;
  onSelectStudio: (studioId: string) => void;
  onSelectSubTab: (tab: 'config' | 'reports') => void;
  onRefresh: () => void;
}

export function AdminStudioSelectorBar({
  studios,
  selectedStudioId,
  subTab,
  loading,
  onSelectStudio,
  onSelectSubTab,
  onRefresh,
}: AdminStudioSelectorBarProps) {
  return (
    <div
      className="admin-card admin-card--padded"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: '0.75rem',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
      }}
    >
      <SelectField
        id="admin-studio-selector"
        label="Studio Workspace"
        compact
        value={selectedStudioId}
        onChange={(e) => onSelectStudio(e.target.value)}
        wrapperStyle={{ flex: '1 1 280px', minWidth: 0 }}
      >
        {studios.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name} (/{s.slug} - {s.status} - {s.printerCount ?? 0} printers)
          </option>
        ))}
      </SelectField>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
        <div role="tablist" aria-label="Studio Printer Views" className="admin-tab-group">
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'config'}
            onClick={() => onSelectSubTab('config')}
            className="admin-tab-pill"
          >
            Printers &amp; Pricing
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'reports'}
            onClick={() => onSelectSubTab('reports')}
            className="admin-tab-pill"
          >
            Print Activity &amp; Reports
          </button>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="admin-btn admin-btn--secondary"
        >
          Refresh
        </button>
      </div>
    </div>
  );
}
