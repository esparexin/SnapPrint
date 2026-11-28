import { describe, expect, it, vi } from 'vitest';
import { deleteStudioPrinter } from './printer-client.js';

describe('deleteStudioPrinter client', () => {
  it('issues DELETE /studios/:id/printers/:printerId', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, printerId: 'prn_delete_1' }),
    });

    const res = await deleteStudioPrinter(
      'std_test_1',
      'prn_delete_1',
      mockFetch as unknown as typeof fetch
    );

    expect(res.success).toBe(true);
    expect(res.printerId).toBe('prn_delete_1');
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toContain('/studios/std_test_1/printers/prn_delete_1');
    expect(init.method).toBe('DELETE');
  });

  it('throws PrinterApiError when deletion fails', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      json: async () => ({ message: 'Printer not found', code: 'PRINTER_NOT_FOUND' }),
    });

    await expect(
      deleteStudioPrinter('std_test_1', 'prn_missing', mockFetch as unknown as typeof fetch)
    ).rejects.toThrow(/Printer not found/);
  });
});
