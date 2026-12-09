'use client';

import React, { useRef } from 'react';
import { adminLayoutStyles } from './admin-layout-styles';
import { AdminTabType } from './admin-tab-route';

export type { AdminTabType };

interface AdminPortalHeaderProps {
  email: string;
  activeTab: AdminTabType;
  onSelectTab: (tab: AdminTabType) => void;
  onRefresh: () => void;
  onOpenAccountSettings?: () => void;
  onLogout: () => void;
}

const TABS: { id: AdminTabType; label: string }[] = [
  { id: 'overview', label: 'Overview & Tenants' },
  { id: 'printers_pricing', label: 'Printers & Pricing' },
  { id: 'subscriptions', label: 'Subscriptions' },
  { id: 'plans', label: 'Plans Catalog' },
  { id: 'users', label: 'Users & RBAC' },
  { id: 'deleted_users', label: 'Deleted Users' },
  { id: 'audit', label: 'Audit Trail' },
];

export function AdminPortalHeader({
  email,
  activeTab,
  onSelectTab,
  onRefresh,
  onOpenAccountSettings,
  onLogout,
}: AdminPortalHeaderProps) {
  const tabRefs = useRef<Partial<Record<AdminTabType, HTMLButtonElement | null>>>({});

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    const lastIdx = TABS.length - 1;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = idx === lastIdx ? 0 : idx + 1;
    else if (e.key === 'ArrowLeft') nextIdx = idx === 0 ? lastIdx : idx - 1;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = lastIdx;
    if (nextIdx === null) return;
    e.preventDefault();
    const target = TABS[nextIdx];
    onSelectTab(target.id);
    tabRefs.current[target.id]?.focus();
  };

  return (
    <header style={adminLayoutStyles.header} className="portal-topbar">
      <div className="portal-container portal-topbar-inner">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <h1
              style={{
                fontSize: '1.25rem',
                fontWeight: 700,
                color: 'var(--color-text)',
                letterSpacing: '-0.02em',
                margin: 0,
              }}
            >
              SnapPrint
            </h1>
            <span className="admin-badge admin-badge--purple">Platform Admin</span>
          </div>
          <p style={adminLayoutStyles.userSubtext}>
            Signed in as <strong style={{ color: '#334155' }}>{email}</strong>
          </p>
        </div>
        <div className="admin-filter-row">
          <button type="button" onClick={onRefresh} className="admin-btn admin-btn--secondary">
            Refresh
          </button>
          {onOpenAccountSettings && (
            <button
              type="button"
              onClick={onOpenAccountSettings}
              className="admin-btn admin-btn--secondary"
            >
              Account Settings
            </button>
          )}
          <button type="button" onClick={onLogout} className="admin-btn admin-btn--danger">
            Sign Out
          </button>
        </div>
      </div>

      <div style={{ borderTop: '1px solid #f1f5f9' }}>
        <div className="portal-container">
          <nav
            aria-label="Platform Admin Sections"
            className="portal-menu-nav"
            style={{ paddingBlock: '0.5rem', marginBottom: 0 }}
          >
            <div role="tablist" aria-label="Admin Views" className="portal-tablist">
              {TABS.map((t, idx) => {
                const isSelected = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    ref={(el) => {
                      tabRefs.current[t.id] = el;
                    }}
                    id={`admin-tab-${t.id}`}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    tabIndex={isSelected ? 0 : -1}
                    onClick={() => onSelectTab(t.id)}
                    onKeyDown={(e) => handleTabKeyDown(e, idx)}
                    className="portal-tab"
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </nav>
        </div>
      </div>
    </header>
  );
}
