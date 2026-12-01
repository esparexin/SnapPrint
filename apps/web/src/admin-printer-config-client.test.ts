import { describe, expect, it, vi } from 'vitest';
import {
  adminCreateCustomPaperSize,
  adminCreatePrinter,
  adminUpdatePrinter,
  getAdminStudioPrinters,
  getAdminStudioReportSummary,
  listAdminStudioOrders,
} from './platform-admin-printer-client';
import { getTabFetchRequirements } from '../app/admin/use-admin-portal-data';

describe('Platform Admin Printer & Reports Client', () => {
  it('requests studios for printers_pricing tab in useAdminPortalData', () => {
    expect(getTabFetchRequirements('printers_pricing')).toEqual({
      needsMetrics: false,
      needsStudios: true,
      needsAudit: false,
      needsUsers: false,
    });
  });

  it('calls correct Admin endpoints for printer management, custom sizes, and reports', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true }),
    });

    await getAdminStudioPrinters('std_1', mockFetch as unknown as typeof fetch);
    expect(mockFetch).toHaveBeenLastCalledWith(
      expect.stringContaining('/admin/studios/std_1/printers'),
      expect.objectContaining({ method: 'GET', credentials: 'include' })
    );

    await adminCreatePrinter(
      'std_1',
      {
        name: 'Canon',
        role: 'active_bw',
        isColorSupported: false,
        duplexSupport: 'unsupported',
        supportedPaperSizes: ['A4'],
      },
      mockFetch as unknown as typeof fetch
    );
    expect(mockFetch).toHaveBeenLastCalledWith(
      expect.stringContaining('/admin/studios/std_1/printers'),
      expect.objectContaining({ method: 'POST' })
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
});
