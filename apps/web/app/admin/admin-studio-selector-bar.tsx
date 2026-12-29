'use client';

import React from 'react';
import { PlatformStudioItem } from '@snapprint/contracts';
import { SelectField } from '../components/form';
import { adminCardStyle, adminTabBtn } from './admin-printer-styles';

interface AdminStudioSelectorBarProps {
  studios: PlatformStudioItem[];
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
      style={{
        ...adminCardStyle,
        display: 'flex',
        flexWrap: 'wrap',
        gap: '12px',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
      }}
    >
      <SelectField
        id="admin-studio-selector"
        label="Select Operator / Shop / Studio"
        value={selectedStudioId}
        onChange={(e) => onSelectStudio(e.target.value)}
        wrapperStyle={{ flex: '1 1 260px', minWidth: 0 }}
      >
        {studios.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name} (/{s.slug} - {s.status} - {s.printerCount ?? 0} printers)
          </option>
        ))}
      </SelectField>

      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => onSelectSubTab('config')}
          style={adminTabBtn(subTab === 'config')}
        >
          Printers &amp; Pricing
        </button>
        <button
          type="button"
          onClick={() => onSelectSubTab('reports')}
          style={adminTabBtn(subTab === 'reports')}
        >
          Print Activity &amp; Reports
        </button>
        <button type="button" onClick={onRefresh} disabled={loading} style={adminTabBtn(false)}>
          Refresh
        </button>
      </div>
    </div>
  );
}
