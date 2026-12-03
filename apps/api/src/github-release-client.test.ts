import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  fetchLatestGitHubServiceRelease,
  resetGitHubReleaseCacheForTesting,
} from './github-release-client.js';

describe('GitHub Release Client', () => {
  beforeEach(() => {
    resetGitHubReleaseCacheForTesting();
  });

  it('returns null when GitHub API fails', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
    });

    const svc = await fetchLatestGitHubServiceRelease(mockFetch as unknown as typeof fetch);
    expect(svc).toBeNull();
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
