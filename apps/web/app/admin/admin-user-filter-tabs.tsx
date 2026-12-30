'use client';

import React from 'react';
import { PlatformUserCounts, PlatformUserScopeFilter } from '@snapprint/contracts';

export type ScopeFilter = PlatformUserScopeFilter;

const SCOPES: { id: ScopeFilter; label: string }[] = [
  { id: 'all', label: 'All Users' },
  { id: 'platform_admin', label: 'Platform Admins' },
  { id: 'tenant', label: 'Tenant Operators' },
];

export interface AdminUserFilterTabsProps {
  counts: PlatformUserCounts;
  filter: ScopeFilter;
  onSelect: (f: ScopeFilter) => void;
}

export function AdminUserFilterTabs({ counts, filter, onSelect }: AdminUserFilterTabsProps) {
  return (
    <div role="tablist" aria-label="Filter users by role" className="admin-tab-group">
      {SCOPES.map((sc) => {
        const active = filter === sc.id;
        return (
          <button
            key={sc.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelect(sc.id)}
            className="admin-tab-pill"
          >
            {sc.label} ({counts[sc.id]})
          </button>
        );
      })}
    </div>
  );
}
