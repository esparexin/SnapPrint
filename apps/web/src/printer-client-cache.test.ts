import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  clearFleetStatusCache,
  fetchStudioFleetStatus,
  generateAgentPairingKey,
  revokeAgentDevice,
} from './printer-client';
import { updatePrinterConfiguration } from './printer-capability-client';
import { getCachedFleetSnapshot, loadFleetSnapshot } from './printer-fleet-bundle';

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
          code: 'SNAP-1234',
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
        json: async () => ({ success: true, printer: { id: 'prn_1', role: 'primary' } }),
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

  it('loadFleetSnapshot skips /studios/:id fetch when initialStudio is provided and populates snapshot cache', async () => {
    const prevFetch = globalThis.fetch;
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          printers: [],
          allowance: { registeredCount: 0, activeCount: 0, isLimitReached: false },
        }),
      })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ devices: [] }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ standard: [], custom: [], enabledSizes: ['A4'] }),
      });
    globalThis.fetch = mockFetch as unknown as typeof fetch;
    try {
      const studioObj = {
        id: 'std_snap',
        slug: 'snap',
        name: 'Snap Studio',
        status: 'active' as const,
        settings: { currency: 'INR' as const, autoApproveOrders: false, isAcceptingOrders: true },
        createdAt: '',
        updatedAt: '',
      };
      const snap = await loadFleetSnapshot('std_snap', {
        forceFresh: true,
        initialStudio: studioObj,
      });
      expect(snap.studio?.name).toBe('Snap Studio');
      expect(getCachedFleetSnapshot('std_snap')?.studio?.id).toBe('std_snap');
      // Only printers, devices, and paper-sizes should be fetched (no duplicate /studios/:id)
      expect(mockFetch).toHaveBeenCalledTimes(3);
    } finally {
      globalThis.fetch = prevFetch;
    }
  });
});
