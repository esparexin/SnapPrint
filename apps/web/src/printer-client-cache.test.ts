import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  clearFleetStatusCache,
  fetchStudioFleetStatus,
  generateAgentPairingKey,
  revokeAgentDevice,
} from './printer-client';
import { fetchStudioPaperSizes, updatePrinterConfiguration } from './printer-capability-client';

describe('Printer Client Fleet Cache Eviction', () => {
  beforeEach(() => {
    clearFleetStatusCache();
  });

  it('clearFleetStatusCache invalidates the in-memory promise cache', async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ printers: [] }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ devices: [] }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ printers: [] }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ devices: [] }) });

    await fetchStudioFleetStatus('std_1', mockFetch as unknown as typeof fetch);
    expect(mockFetch).toHaveBeenCalledTimes(2);

    clearFleetStatusCache();

    await fetchStudioFleetStatus('std_1', mockFetch as unknown as typeof fetch);
    expect(mockFetch).toHaveBeenCalledTimes(4);
  });

  it('generateAgentPairingKey clears fleet cache', async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ printers: [] }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ devices: [] }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          code: 'SNAP-1234-ABCD',
          studioId: 'std_1',
          expiresAt: '2026-11-26T00:00:00.000Z',
          status: 'active',
        }),
      })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ printers: [] }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ devices: [] }) });

    await fetchStudioFleetStatus('std_1', mockFetch as unknown as typeof fetch);
    await generateAgentPairingKey('std_1', mockFetch as unknown as typeof fetch);
    await fetchStudioFleetStatus('std_1', mockFetch as unknown as typeof fetch);

    expect(mockFetch).toHaveBeenCalledTimes(5);
  });

  it('updatePrinterConfiguration clears fleet cache when updating role', async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ printers: [] }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ devices: [] }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          printer: {
            id: 'prn_1',
            studioId: 'std_1',
            name: 'Printer 1',
            driverName: 'Driver 1',
            role: 'primary',
            isColorSupported: false,
            supportedPaperSizes: ['A4'],
            status: 'online',
            lastSeenAt: '2026-11-26T00:00:00.000Z',
          },
        }),
      })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ printers: [] }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ devices: [] }) });

    await fetchStudioFleetStatus('std_1', mockFetch as unknown as typeof fetch);
    await updatePrinterConfiguration(
      'std_1',
      'prn_1',
      { role: 'primary' },
      mockFetch as unknown as typeof fetch
    );
    await fetchStudioFleetStatus('std_1', mockFetch as unknown as typeof fetch);

    expect(mockFetch).toHaveBeenCalledTimes(5);
  });

  it('revokeAgentDevice clears fleet cache', async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ printers: [] }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ devices: [] }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, deviceId: 'dev_1', status: 'revoked' }),
      })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ printers: [] }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ devices: [] }) });

    await fetchStudioFleetStatus('std_1', mockFetch as unknown as typeof fetch);
    await revokeAgentDevice('std_1', 'dev_1', mockFetch as unknown as typeof fetch);
    await fetchStudioFleetStatus('std_1', mockFetch as unknown as typeof fetch);

    expect(mockFetch).toHaveBeenCalledTimes(5);
  });

  it('reuses resolved fleet and paper sizes without fetching studio details', async () => {
    const mockFetch = vi.fn(async (url: string | URL | Request) => {
      const pathname = new URL(String(url)).pathname;
      if (pathname.endsWith('/printers')) return Response.json({ printers: [] });
      if (pathname.endsWith('/devices')) return Response.json({ devices: [] });
      if (pathname.endsWith('/paper-sizes')) return Response.json({ standard: [], custom: [] });
      throw new Error(`Unexpected request: ${pathname}`);
    }) as typeof fetch;
    await Promise.all([
      fetchStudioFleetStatus('std_snap', mockFetch),
      fetchStudioFleetStatus('std_snap', mockFetch),
      fetchStudioPaperSizes('std_snap', undefined, mockFetch),
      fetchStudioPaperSizes('std_snap', undefined, mockFetch),
    ]);
    expect(mockFetch).toHaveBeenCalledTimes(3);
  });
});
