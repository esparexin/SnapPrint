import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  fetchLatestGitHubAgentRelease,
  fetchLatestGitHubServiceRelease,
  resetGitHubReleaseCacheForTesting,
} from './github-release-client.js';

describe('GitHub Release Client', () => {
  beforeEach(() => {
    resetGitHubReleaseCacheForTesting();
  });

  it('fetches and parses release metadata from GitHub', async () => {
    const mockData = {
      tag_name: 'v0.1.6',
      published_at: '2026-11-28T09:11:42Z',
      assets: [
        {
          name: 'SnapPrint-Print-Agent-v0.1.6.msi',
          size: 29208576,
          browser_download_url:
            'https://github.com/esparexin/SnapPrint/releases/download/v0.1.6/SnapPrint-Print-Agent-v0.1.6.msi',
          digest: 'sha256:2082a7b4c164b8860207e31994908c81193cdb2d48c56efa9064d5c5d8b403d4',
        },
      ],
    };

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => mockData,
    });

    const meta = await fetchLatestGitHubAgentRelease(mockFetch as unknown as typeof fetch);
    expect(meta).not.toBeNull();
    expect(meta?.version).toBe('0.1.6');
    expect(meta?.sizeBytes).toBe(29208576);
    expect(meta?.sha256).toBe('2082a7b4c164b8860207e31994908c81193cdb2d48c56efa9064d5c5d8b403d4');
    expect(mockFetch).toHaveBeenCalledTimes(1);

    // Verify cache hit
    const cached = await fetchLatestGitHubAgentRelease(mockFetch as unknown as typeof fetch);
    expect(cached?.version).toBe('0.1.6');
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('returns null when GitHub API fails', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
    });

    const meta = await fetchLatestGitHubAgentRelease(mockFetch as unknown as typeof fetch);
    expect(meta).toBeNull();
  });

  it('parses SnapPrintService.exe asset from latest GitHub release', async () => {
    const mockData = {
      tag_name: 'v0.1.8',
      published_at: '2026-12-01T10:00:00Z',
      assets: [
        {
          name: 'SnapPrintService.exe',
          size: 64512,
          browser_download_url:
            'https://github.com/esparexin/SnapPrint/releases/download/v0.1.8/SnapPrintService.exe',
          digest: 'sha256:abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789',
        },
      ],
    };

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => mockData,
    });

    const svc = await fetchLatestGitHubServiceRelease(mockFetch as unknown as typeof fetch);
    expect(svc).not.toBeNull();
    expect(svc?.version).toBe('0.1.8');
    expect(svc?.binaryName).toBe('SnapPrintService.exe');
    expect(svc?.downloadUrl).toContain('v0.1.8/SnapPrintService.exe');
    expect(svc?.sha256).toBe('abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789');
  });

  it('prefers versioned SnapPrintService-vX.Y.Z.exe asset over unversioned fallback', async () => {
    const mockData = {
      tag_name: 'v0.1.9',
      published_at: '2026-12-01T11:30:00Z',
      assets: [
        {
          name: 'SnapPrintService.exe',
          size: 64512,
          browser_download_url:
            'https://github.com/esparexin/SnapPrint/releases/download/v0.1.9/SnapPrintService.exe',
          digest: 'sha256:1111',
        },
        {
          name: 'SnapPrintService-v0.1.9.exe',
          size: 64512,
          browser_download_url:
            'https://github.com/esparexin/SnapPrint/releases/download/v0.1.9/SnapPrintService-v0.1.9.exe',
          digest: 'sha256:2222',
        },
      ],
    };

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => mockData,
    });

    const svc = await fetchLatestGitHubServiceRelease(mockFetch as unknown as typeof fetch);
    expect(svc?.binaryName).toBe('SnapPrintService-v0.1.9.exe');
    expect(svc?.downloadUrl).toContain('SnapPrintService-v0.1.9.exe');
    expect(svc?.sha256).toBe('2222');
  });
});
