import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { AuthResponse, PlatformStudioItem } from '@snapprint/contracts';
import { AdminKpiGrid } from '../app/admin/admin-kpi-grid';
import { AdminPortalHeader } from '../app/admin/admin-portal-header';
import { AdminPortalView } from '../app/admin/admin-portal-view';
import { AdminShopTable } from '../app/admin/admin-shop-table';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

describe('Admin Dashboard Consolidation & UI Consistency (Issue #228)', () => {
  const sampleAuth: AuthResponse = {
    user: {
      id: 'usr_admin_1',
      email: 'admin@snapprint.in',
      name: 'Platform Admin',
      status: 'active',
      createdAt: '2026-06-01T00:00:00.000Z',
      updatedAt: '2026-06-01T00:00:00.000Z',
    },
    memberships: [
      {
        userId: 'usr_admin_1',
        studioId: 'system_root',
        role: 'platform_admin',
        status: 'active',
        createdAt: '2026-06-01T00:00:00.000Z',
      },
    ],
  };

  it('consolidates Overview & Metrics and Tenants Directory into Overview & Tenants while preserving Audit Trail tab', () => {
    const html = renderToStaticMarkup(
      React.createElement(AdminPortalHeader, {
        email: 'admin@snapprint.in',
        activeTab: 'overview',
        onSelectTab: vi.fn(),
        onRefresh: vi.fn(),
        onLogout: vi.fn(),
      })
    );

    expect(html).toContain('Overview &amp; Tenants');
    expect(html).toContain('Audit Trail');
    expect(html).not.toContain('Overview &amp; Metrics');
    expect(html).not.toContain('Tenants Directory');
    expect(html).toContain('class="portal-topbar"');
    expect(html).toContain('class="portal-tablist"');
    expect(html).toContain('class="portal-tab"');
    expect(html).toContain('role="tablist"');
    expect(html).toContain('aria-selected="true"');
  });

  it('does not render Immutable Audit Trail inside the default overview workspace', () => {
    const html = renderToStaticMarkup(
      React.createElement(AdminPortalView, {
        auth: sampleAuth,
        onLogout: vi.fn(),
      })
    );

    expect(html).toContain('Overview &amp; Tenants');
    expect(html).toContain('Tenants Directory');
    expect(html).not.toContain('Immutable Audit Trail');
  });

  it('renders compact KPI cards without noisy KPI pill and clean directory actions without emojis', () => {
    const kpiHtml = renderToStaticMarkup(
      React.createElement(AdminKpiGrid, {
        metrics: {
          totalStudios: 4,
          activeStudios: 2,
          onboardingStudios: 1,
          suspendedStudios: 1,
          totalOrdersCount: 120,
          totalPaidVolumeMinor: 450000,
          currency: 'INR',
        },
        loading: false,
        selectedFilter: 'all',
        onSelectFilter: vi.fn(),
      })
    );

    expect(kpiHtml).toContain('Total Studios');
    expect(kpiHtml).not.toContain('Filtered');
    expect(kpiHtml).not.toContain('>KPI<');

    const filteredKpiHtml = renderToStaticMarkup(
      React.createElement(AdminKpiGrid, {
        metrics: {
          totalStudios: 4,
          activeStudios: 2,
          onboardingStudios: 1,
          suspendedStudios: 1,
          totalOrdersCount: 120,
          totalPaidVolumeMinor: 450000,
          currency: 'INR',
        },
        loading: false,
        selectedFilter: 'pending_onboarding',
        onSelectFilter: vi.fn(),
      })
    );
    expect(filteredKpiHtml).toContain('Filtered');

    const studios: PlatformStudioItem[] = [
      {
        id: 'std_1',
        slug: 'alpha-print',
        name: 'Alpha Print',
        status: 'active',
        printerCount: 2,
        payment: {
          enableCounterPayment: true,
          enableOnlinePayment: true,
          isRazorpayConfirmed: true,
        },
        createdAt: '2026-06-01T00:00:00.000Z',
        updatedAt: '2026-06-01T00:00:00.000Z',
      },
    ];

    const tableHtml = renderToStaticMarkup(
      React.createElement(AdminShopTable, {
        studios,
        loading: false,
        currentPage: 1,
        totalPages: 1,
        totalStudios: studios.length,
        onPageChange: vi.fn(),
        onInspect: vi.fn(),
        onManageStatus: vi.fn(),
        onManageSubscription: vi.fn(),
        onConfigurePrinters: vi.fn(),
        onFilterChange: vi.fn(),
      })
    );

    expect(tableHtml).toContain('2 Printers');
    expect(tableHtml).toContain('Plan');
    expect(tableHtml).toContain('Details');
    expect(tableHtml).not.toContain('🖨️');
    expect(tableHtml).not.toContain('⚡');
  });

  it('defines centralized admin design system classes and mobile 2-column KPI grid in globals.css', () => {
    const css = fs.readFileSync(path.resolve(__dirname, '../app/globals.css'), 'utf-8');
    expect(css).toContain('.admin-shell');
    expect(css).toContain('.admin-kpi-grid');
    expect(css).toContain('.admin-badge--success');
    expect(css).toContain('.admin-btn--sm');
    expect(css).toContain('.admin-table-wrap');
  });
});
