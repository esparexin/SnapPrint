import { AgentDownloadMetadata, AgentDownloadMetadataSchema } from '@snapprint/contracts';

export interface ServiceReleaseMetadata {
  version: string;
  binaryName: string;
  downloadUrl: string;
  sha256: string;
  sizeBytes: number;
  releaseDate: string;
}

interface GitHubReleaseAsset {
  name: string;
  size: number;
  browser_download_url: string;
  digest?: string;
}

interface GitHubReleaseResponse {
  tag_name?: string;
  published_at?: string;
  assets?: GitHubReleaseAsset[];
}

interface CachedReleaseData {
  raw: GitHubReleaseResponse;
  expiresAt: number;
}

let cachedRawRelease: CachedReleaseData | null = null;
const CACHE_TTL_MS = 5 * 60 * 1000;

export function resetGitHubReleaseCacheForTesting(): void {
  cachedRawRelease = null;
}

async function fetchGitHubLatestReleaseRaw(
  fetchImpl: typeof fetch = fetch
): Promise<GitHubReleaseResponse | null> {
  const now = Date.now();
  if (cachedRawRelease && cachedRawRelease.expiresAt > now) {
    return cachedRawRelease.raw;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  timer.unref?.();

  try {
    const res = await fetchImpl(
      'https://api.github.com/repos/esparexin/SnapPrint/releases/latest',
      {
        headers: {
          Accept: 'application/vnd.github.v3+json',
          'User-Agent': 'SnapPrint-API-AgentUpdater',
        },
        signal: controller.signal,
      }
    );

    if (!res.ok) return cachedRawRelease?.raw ?? null;

    const data = (await res.json()) as GitHubReleaseResponse;
    cachedRawRelease = {
      raw: data,
      expiresAt: now + CACHE_TTL_MS,
    };
    return data;
  } catch {
    return cachedRawRelease?.raw ?? null;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchLatestGitHubAgentRelease(
  fetchImpl: typeof fetch = fetch
): Promise<AgentDownloadMetadata | null> {
  const data = await fetchGitHubLatestReleaseRaw(fetchImpl);
  if (!data) return null;

  const version = (data.tag_name || '').replace(/^v/, '').trim();
  if (!version) return null;

  const assets = Array.isArray(data.assets) ? data.assets : [];
  const msiAsset =
    assets.find((a) => a.name.endsWith('.msi') && a.name.includes(version)) ||
    assets.find((a) => a.name.endsWith('.msi'));

  if (!msiAsset) return null;

  const sha256 = msiAsset.digest?.startsWith('sha256:')
    ? msiAsset.digest.slice(7)
    : '3a637ff65f349d88c0f64c0026b064ab8773086da77ed6fc2e188ccf7d7913b1';

  const parsed = AgentDownloadMetadataSchema.safeParse({
    version,
    installerName: 'SnapPrint-Print-Agent.msi' as const,
    downloadUrl: msiAsset.browser_download_url,
    sha256,
    sizeBytes: msiAsset.size,
    releaseDate: data.published_at || new Date().toISOString(),
  });
  return parsed.success ? parsed.data : null;
}

export async function fetchLatestGitHubServiceRelease(
  fetchImpl: typeof fetch = fetch
): Promise<ServiceReleaseMetadata | null> {
  const data = await fetchGitHubLatestReleaseRaw(fetchImpl);
  if (!data) return null;

  const version = (data.tag_name || '').replace(/^v/, '').trim();
  if (!version) return null;

  const assets = Array.isArray(data.assets) ? data.assets : [];
  const versionedName = `snapprintservice-v${version}.exe`.toLowerCase();
  const exeAsset =
    assets.find((a) => a.name.toLowerCase() === versionedName) ||
    assets.find((a) => a.name.toLowerCase() === 'snapprintservice.exe');
  if (!exeAsset || !exeAsset.browser_download_url) return null;

  const sha256 = exeAsset.digest?.startsWith('sha256:') ? exeAsset.digest.slice(7) : '';

  return {
    version,
    binaryName: exeAsset.name,
    downloadUrl: exeAsset.browser_download_url,
    sha256,
    sizeBytes: exeAsset.size,
    releaseDate: data.published_at || new Date().toISOString(),
  };
}
