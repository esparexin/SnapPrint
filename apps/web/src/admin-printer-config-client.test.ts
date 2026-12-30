import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;
import { AdminPrinterConfigPanel } from '../app/admin/admin-printer-config-panel';
import { AdminPrinterFleetPanel } from '../app/admin/admin-printer-fleet-panel';
import { AdminPrinterSizesPanel } from '../app/admin/admin-printer-sizes-panel';
import {
  adminCreateCustomPaperSize,
  adminUpdatePrinter,
  getAdminStudioPrinters,
  getAdminStudioReportSummary,
  listAdminStudioOrders,
} from './platform-admin-printer-client';
import { getTabFetchRequirements } from '../app/admin/use-admin-portal-data';

describe('Platform Admin Printer & Reports Client', () => {
  it('requests studio options instead of paginated directory studios for printers_pricing tab', () => {
    expect(getTabFetchRequirements('printers_pricing')).toEqual({
      needsMetrics: false,
      needsStudios: false,
      needsStudioOptions: true,
      needsSubscriptions: false,
      needsAudit: false,
      needsUsers: false,
    });
  });

  it('calls correct Admin endpoints for printer management, custom sizes, and reports', async () => {
    const mockFetch = vi.fn(async (input: string) => {
      const path = new URL(input).pathname;
      if (path.endsWith('/printers'))
        return Response.json({
          studio: { id: 'std_1', slug: 'shop', name: 'Print Shop', status: 'active' },
          allowance: { registeredCount: 0, activeCount: 0, isLimitReached: false },
          printers: [],
          devices: [],
        });
      if (path.endsWith('/summary'))
        return Response.json({
          studioId: 'std_1',
          jobs: { total: 0, completed: 0, failed: 0, pending: 0, processing: 0, stalled: 0 },
          pages: {
            totalPagesPrinted: 0,
            totalSheets: 0,
            bwPages: 0,
            colorPages: 0,
            singleSidedPages: 0,
            duplexSheets: 0,
            bwJobs: 0,
            colorJobs: 0,
            singleSidedJobs: 0,
            duplexJobs: 0,
          },
          financials: {
            totalOrdersCount: 0,
            cancelledOrdersCount: 0,
            totalChargesMinor: 0,
            totalPaidMinor: 0,
            pendingPaymentsMinor: 0,
            refundedMinor: 0,
          },
          byPrinter: [],
          byPaperSize: [],
        });
      if (path.endsWith('/orders')) return Response.json({ orders: [], total: 0 });
      if (path.endsWith('/printers/prn_1'))
        return Response.json({
          success: true,
          printer: {
            id: 'prn_1',
            studioId: 'std_1',
            name: 'LaserJet',
            driverName: 'HP Driver',
            role: 'primary',
            isColorSupported: false,
            printMode: 'bw_only',
            supportedPaperSizes: ['A4'],
            duplexSupport: 'supported',
            supportedDuplexSizes: ['A4'],
            capabilityProvenance: 'manual_verified',
            status: 'online',
            isDefaultOsPrinter: true,
            isEnabled: false,
            assignmentType: 'agent_discovered',
            customPaperSizes: [],
            lastSeenAt: '2026-12-19T00:00:00.000Z',
          },
        });
      if (path.endsWith('/paper-sizes'))
        return Response.json({
          id: 'cps_1',
          studioId: 'std_1',
          printerId: 'prn_1',
          name: '12x18',
          width: 12,
          height: 18,
          unit: 'in',
          isEnabled: true,
          createdAt: '2026-12-19T00:00:00.000Z',
          updatedAt: '2026-12-19T00:00:00.000Z',
        });
      return Response.json({ success: true });
    });

    await getAdminStudioPrinters('std_1', mockFetch as unknown as typeof fetch);
    expect(mockFetch).toHaveBeenLastCalledWith(
      expect.stringContaining('/admin/studios/std_1/printers'),
      expect.objectContaining({ method: 'GET', credentials: 'include' })
    );

    await adminUpdatePrinter(
      'std_1',
      'prn_1',
      { isEnabled: false },
      mockFetch as unknown as typeof fetch
    );
    expect(mockFetch).toHaveBeenLastCalledWith(
      expect.stringContaining('/admin/studios/std_1/printers/prn_1'),
      expect.objectContaining({ method: 'PATCH' })
    );

    await adminCreateCustomPaperSize(
      'std_1',
      'prn_1',
      { name: '12x18', width: 12, height: 18, unit: 'in' },
      mockFetch as unknown as typeof fetch
    );
    expect(mockFetch).toHaveBeenLastCalledWith(
      expect.stringContaining('/admin/studios/std_1/printers/prn_1/paper-sizes'),
      expect.objectContaining({ method: 'POST' })
    );

    await getAdminStudioReportSummary('std_1', mockFetch as unknown as typeof fetch);
    expect(mockFetch).toHaveBeenLastCalledWith(
      expect.stringContaining('/admin/studios/std_1/reports/summary'),
      expect.objectContaining({ method: 'GET' })
    );

    await listAdminStudioOrders(
      'std_1',
      { status: 'completed', limit: 10, skip: 20 },
      mockFetch as unknown as typeof fetch
    );
    expect(mockFetch).toHaveBeenLastCalledWith(
      expect.stringContaining(
        '/admin/studios/std_1/reports/orders?status=completed&limit=10&skip=20'
      ),
      expect.objectContaining({ method: 'GET' })
    );
  });

  it('renders compact paper size labels and omits Add Printer and Remove Printer controls', () => {
    const samplePrinter = {
      id: 'prn_admin_1',
      studioId: 'std_1',
      name: 'Canon iR3025',
      driverName: 'Canon iR3025 PCL6',
      role: 'primary' as const,
      isColorSupported: false,
      printMode: 'bw_only' as const,
      supportedPaperSizes: ['A4', 'letter'] as ('A4' | 'letter')[],
      duplexSupport: 'supported' as const,
      supportedDuplexSizes: ['letter'] as ('A4' | 'letter')[],
      capabilityProvenance: 'manual_verified' as const,
      status: 'online' as const,
      isDefaultOsPrinter: true,
      isEnabled: true,
      assignmentType: 'agent_discovered' as const,
      customPaperSizes: [],
      lastSeenAt: '2026-12-08T10:00:00.000Z',
    };

    const fleetHtml = renderToStaticMarkup(
      React.createElement(AdminPrinterFleetPanel, {
        printers: [samplePrinter],
        selectedPrinterId: samplePrinter.id,
        onSelectPrinter: vi.fn(),
      })
    );
    expect(fleetHtml).not.toContain('Add Printer');

    const configHtml = renderToStaticMarkup(
      React.createElement(AdminPrinterConfigPanel, {
        printer: samplePrinter,
        saving: false,
        onSave: vi.fn(),
        onCreateCustomSize: vi.fn(),
        onToggleCustomSize: vi.fn(),
        onDeleteCustomSize: vi.fn(),
      })
    );
    expect(configHtml).not.toContain('Remove Printer');

    const sizesHtml = renderToStaticMarkup(
      React.createElement(AdminPrinterSizesPanel, {
        printerId: samplePrinter.id,
        selectedSizes: ['A4', 'letter'],
        selectedDuplexSizes: ['letter'],
        customSizes: [],
        isDuplexSupported: true,
        saving: false,
        onToggleStandardSize: vi.fn(),
        onToggleDuplexSize: vi.fn(),
        onCreateCustomSize: vi.fn(),
        onToggleCustomSize: vi.fn(),
        onDeleteCustomSize: vi.fn(),
      })
    );
    for (const label of ['A4', 'A3', 'A5', 'A6', 'Letter', 'Legal', '4×6', '5×7']) {
      expect(sizesHtml).toContain(label);
    }
    expect(sizesHtml).not.toContain('A4 Document');
    expect(sizesHtml).not.toContain('Ledger/Plan');
    expect(sizesHtml).not.toContain('210x297mm');
    expect(sizesHtml).toContain('>Letter<');
  });
});
