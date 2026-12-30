import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { AdminPrinterConfigItem, PlatformStudioItem } from '@snapprint/contracts';
import { AdminKpiGrid } from '../app/admin/admin-kpi-grid';
import { AdminPrinterFleetPanel } from '../app/admin/admin-printer-fleet-panel';
import { AdminShopTable } from '../app/admin/admin-shop-table';
import { AdminStudioSelectorBar } from '../app/admin/admin-studio-selector-bar';
import { AdminSubscriptionTierCards } from '../app/admin/admin-subscription-tier-cards';
import { DisclosurePanel } from '../app/components/disclosure-panel';
import { SearchableCombobox } from '../app/components/searchable-combobox';

const render = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

const sampleStudio: PlatformStudioItem = {
  id: 'std_long_1',
  slug: 'jai-ram-xerox-pancard-center',
  name: 'JAI RAM XEROX & PANCARD CENTER',
  status: 'active',
  ownerEmail: 'very.long.owner.address@example.com',
  printerCount: 2,
  createdAt: '2026-12-30T00:00:00.000Z',
  updatedAt: '2026-12-30T00:00:00.000Z',
};

const samplePrinter: AdminPrinterConfigItem = {
  id: 'prn_1',
  studioId: 'std_long_1',
  name: 'EPSON L3250 Series',
  driverName: 'EPSON L3250 Series',
  role: 'primary',
  isColorSupported: true,
  printMode: 'both',
  supportedPaperSizes: ['A4', 'A3'],
  duplexSupport: 'supported',
  supportedDuplexSizes: ['A4'],
  capabilityProvenance: 'manual_verified',
  status: 'online',
  isDefaultOsPrinter: true,
  isEnabled: true,
  assignmentType: 'agent_discovered',
  customPaperSizes: [],
  lastSeenAt: '2026-12-30T00:00:00.000Z',
};

describe('Admin UX, Searchable Combobox, Printer Disclosure & KPI Regressions', () => {
  it('omits Storefront Slug column from Tenants Directory while keeping 7 clean columns and wrap classes', () => {
    const html = render(
      React.createElement(AdminShopTable, {
        studios: [sampleStudio],
        currentPage: 1,
        totalPages: 1,
        totalStudios: 1,
        onPageChange: vi.fn(),
        loading: false,
        onInspect: vi.fn(),
        onManageStatus: vi.fn(),
        onFilterChange: vi.fn(),
      })
    );
    expect(html).not.toContain('Storefront Slug');
    expect(html).not.toContain('/jai-ram-xerox-pancard-center');
    expect(html).toContain('Pending Onboarding');
    expect(html).toContain('admin-td--wrap');
    expect(html).toContain('scope="col"');
  });

  it('renders Total GMV Volume as strictly informational and interactive status KPIs accurately', () => {
    const html = render(
      React.createElement(AdminKpiGrid, {
        metrics: {
          totalStudios: 12,
          activeStudios: 9,
          onboardingStudios: 2,
          suspendedStudios: 1,
          totalOrdersCount: 120,
          totalPaidVolumeMinor: 22700,
          currency: 'INR',
        },
        loading: false,
        selectedFilter: 'suspended',
        onSelectFilter: vi.fn(),
      })
    );
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('Filtered');
    // GMV card is rendered inside a plain <div> without interactive classes or button role
    expect(html).toContain(
      '<div class="admin-kpi-card"><div class="admin-kpi-header"><span class="admin-kpi-title">Total GMV Volume</span>'
    );
  });

  it('renders Subscriptions tier KPI cards as interactive filter controls synchronized with active filter', () => {
    const html = render(
      React.createElement(AdminSubscriptionTierCards, {
        counts: { total: 12, active: 7, free: 6, paid: 1, expired: 1, none: 4 },
        selectedFilter: 'expired',
        onSelectFilter: vi.fn(),
      })
    );
    expect(html).toContain('<button type="button" aria-pressed="true"');
    expect(html).toContain('Filtered');
    for (const label of [
      'Total Tenants',
      'Free Plan Users',
      'Paid Plan Users',
      'Not Enrolled',
      'Expired',
    ]) {
      expect(html).toContain(label);
    }
  });

  it('renders searchable Studio Workspace combobox preserving selected studio label outside options list', () => {
    const barHtml = render(
      React.createElement(AdminStudioSelectorBar, {
        studios: [],
        selectedStudioId: 'std_long_1',
        selectedStudio: {
          id: 'std_long_1',
          slug: 'jai-ram-xerox-pancard-center',
          name: 'JAI RAM XEROX & PANCARD CENTER',
          status: 'active',
          printerCount: 2,
        },
        searchValue: '',
        onSearchChange: vi.fn(),
        totalCount: 300,
        hasMore: true,
        onLoadMore: vi.fn(),
        subTab: 'config',
        loading: false,
        onSelectStudio: vi.fn(),
        onSelectSubTab: vi.fn(),
        onRefresh: vi.fn(),
      })
    );
    expect(barHtml).toContain('role="combobox"');
    expect(barHtml).toContain('JAI RAM XEROX &amp; PANCARD CENTER (/jai-ram-xerox-pancard-center)');

    const comboHtml = render(
      React.createElement(SearchableCombobox, {
        label: 'Studio',
        options: [{ value: 'std_1', label: 'Shop 1', meta: 'active' }],
        value: 'std_1',
        searchValue: '',
        onSearchChange: vi.fn(),
        onSelect: vi.fn(),
      })
    );
    expect(comboHtml).toContain('aria-autocomplete="list"');
    expect(comboHtml).toContain('aria-expanded="false"');
  });

  it('renders Assigned Printers with Expand All / Collapse All and DisclosurePanel hiding body without unmounting', () => {
    const fleetHtml = render(
      React.createElement(AdminPrinterFleetPanel, {
        printers: [
          samplePrinter,
          {
            ...samplePrinter,
            id: 'prn_2',
            name: 'HP LaserJet',
            isEnabled: false,
            status: 'offline',
          },
        ],
        expandedPrinterIds: ['prn_1'],
        dirtyPrinterIds: new Set(['prn_2']),
        onTogglePrinter: vi.fn(),
        onExpandAll: vi.fn(),
        onCollapseAll: vi.fn(),
        renderPrinterConfig: (p) =>
          React.createElement('div', { 'data-form-printer': p.id }, `Form:${p.name}`),
      })
    );
    expect(fleetHtml).toContain('Expand All');
    expect(fleetHtml).toContain('Collapse All');
    expect(fleetHtml).toContain('Unsaved');
    expect(fleetHtml).toContain('aria-expanded="true"');
    expect(fleetHtml).toContain('aria-expanded="false"');
    // Both expanded and collapsed forms stay in DOM (collapsed uses hidden attribute to keep unsaved state)
    expect(fleetHtml).toContain('data-form-printer="prn_1"');
    expect(fleetHtml).toContain('data-form-printer="prn_2"');
    expect(fleetHtml).toContain('hidden=""');

    const disclosureHtml = render(
      React.createElement(DisclosurePanel, {
        expanded: false,
        onToggle: vi.fn(),
        title: 'Test Printer',
        subtitle: 'Summary',
        children: React.createElement('span', null, 'Body Content'),
      })
    );
    expect(disclosureHtml).toContain('aria-expanded="false"');
    expect(disclosureHtml).toContain('hidden=""');
    expect(disclosureHtml).toContain('Body Content');
  });
});
