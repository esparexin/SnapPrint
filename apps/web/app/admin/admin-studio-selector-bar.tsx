'use client';

import React, { useMemo } from 'react';
import { PlatformStudioOption } from '@snapprint/contracts';
import { ComboboxOption, SearchableCombobox } from '../components/searchable-combobox';

interface AdminStudioSelectorBarProps {
  studios: PlatformStudioOption[];
  selectedStudioId: string;
  selectedStudio?: PlatformStudioOption | null;
  searchValue?: string;
  onSearchChange?: (search: string) => void;
  totalCount?: number;
  hasMore?: boolean;
  onLoadMore?: () => void;
  optionsError?: string | null;
  subTab: 'config' | 'reports';
  loading: boolean;
  onSelectStudio: (studioId: string) => void;
  onSelectSubTab: (tab: 'config' | 'reports') => void;
  onRefresh: () => void;
}

function toStudioComboboxOption(s: PlatformStudioOption): ComboboxOption {
  const count = s.printerCount ?? 0;
  return {
    value: s.id,
    label: `${s.name} (/${s.slug})`,
    meta: `${s.status} · ${count} ${count === 1 ? 'printer' : 'printers'}`,
  };
}

export function AdminStudioSelectorBar({
  studios,
  selectedStudioId,
  selectedStudio,
  searchValue = '',
  onSearchChange = () => {},
  totalCount,
  hasMore = false,
  onLoadMore,
  optionsError = null,
  subTab,
  loading,
  onSelectStudio,
  onSelectSubTab,
  onRefresh,
}: AdminStudioSelectorBarProps) {
  const options = useMemo(() => studios.map(toStudioComboboxOption), [studios]);
  const selectedOpt = useMemo(() => {
    const match = studios.find((s) => s.id === selectedStudioId) ?? selectedStudio;
    return match ? toStudioComboboxOption(match) : null;
  }, [studios, selectedStudio, selectedStudioId]);

  return (
    <div
      className="admin-card admin-card--padded admin-card--overflow-visible"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: '0.75rem',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
      }}
    >
      <div style={{ flex: '1 1 280px', minWidth: 0 }}>
        <SearchableCombobox
          id="admin-studio-selector"
          label="Studio Workspace"
          options={options}
          value={selectedStudioId}
          selectedOption={selectedOpt}
          searchValue={searchValue}
          onSearchChange={onSearchChange}
          onSelect={onSelectStudio}
          placeholder="Search studio by name or slug..."
          loading={loading}
          error={optionsError}
          emptyMessage="No matching studios found."
          totalCount={totalCount}
          hasMore={hasMore}
          onLoadMore={onLoadMore}
        />
      </div>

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
