import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  fetchLatestGitHubServiceRelease,
  ServiceReleaseMetadata,
} from './github-release-client.js';

export interface NativeServiceDownloadOptions {
  servicePath?: string;
  allowRemoteRelease?: boolean;
  fetchLatestRelease?: () => Promise<ServiceReleaseMetadata | null>;
}

function resolveBundledServiceVersion(): string {
  const candidates = [
    join(process.cwd(), 'apps', 'print-service', 'package.json'),
    join(process.cwd(), '..', 'print-service', 'package.json'),
    join(import.meta.dirname, '..', '..', 'print-service', 'package.json'),
    join(import.meta.dirname, '..', '..', '..', 'print-service', 'package.json'),
  ];
  for (const pkgPath of candidates) {
    if (!existsSync(pkgPath)) continue;
    try {
      const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as { version?: string };
      if (pkg.version?.trim()) return pkg.version.trim();
    } catch {
      // Ignore parse failures and fall through
    }
  }
  return '0.2.5';
}

export const DEFAULT_SERVICE_VERSION = resolveBundledServiceVersion();
export const DEFAULT_SERVICE_BINARY_NAME = `SnapPrintService-v${DEFAULT_SERVICE_VERSION}.exe`;
export const DEFAULT_SERVICE_RELEASE_URL = `https://github.com/esparexin/SnapPrint/releases/latest/download/SnapPrintService.exe`;

function isNewerSemver(candidate: string, baseline: string): boolean {
  const parse = (v: string) =>
    v
      .replace(/^v/i, '')
      .split('.')
      .map((n) => parseInt(n, 10) || 0);
  const a = parse(candidate);
  const b = parse(baseline);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] ?? 0) > (b[i] ?? 0)) return true;
    if ((a[i] ?? 0) < (b[i] ?? 0)) return false;
  }
  return false;
}

export async function nativeServiceDownloadRoutes(
  app: FastifyInstance,
  opts?: NativeServiceDownloadOptions
): Promise<void> {
  const allowRemote =
    opts?.allowRemoteRelease ??
    (process.env.ENABLE_REMOTE_AGENT_RELEASE === 'true' || process.env.NODE_ENV === 'production');

  const resolveServicePath = (): string => {
    if (opts?.servicePath) return opts.servicePath;
    if (process.env.PRINT_SERVICE_BINARY_PATH) return process.env.PRINT_SERVICE_BINARY_PATH;

    const subdirs = [
      join(process.cwd(), 'apps', 'print-service'),
      join(process.cwd(), '..', 'print-service'),
      join(import.meta.dirname, '..', '..', 'print-service'),
      join(import.meta.dirname, '..', '..', '..', 'print-service'),
    ];
    for (const dir of subdirs) {
      for (const folder of ['bin', 'dist']) {
        const candidate = join(dir, folder, 'SnapPrintService.exe');
        if (existsSync(candidate)) return candidate;
      }
    }
    return join(subdirs[0], 'bin', 'SnapPrintService.exe');
  };

  const getServiceData = () => {
    const p = resolveServicePath();
    if (!existsSync(p)) return null;
    const stats = statSync(p);
    if (stats.size < 1024) return null;
    const buffer = readFileSync(p);
    if (buffer.length < 2 || buffer[0] !== 0x4d || buffer[1] !== 0x5a) return null;
    const sha256 = createHash('sha256').update(buffer).digest('hex');
    return { buffer, sizeBytes: stats.size, sha256, releaseDate: stats.mtime.toISOString() };
  };

  const getRemoteRelease = async (): Promise<ServiceReleaseMetadata | null> => {
    if (opts?.fetchLatestRelease) return opts.fetchLatestRelease();
    if (!allowRemote || process.env.NODE_ENV === 'test' || process.env.VITEST) return null;
    return fetchLatestGitHubServiceRelease();
  };

  app.get(
    '/downloads/windows-service/metadata',
    async (request: FastifyRequest, reply: FastifyReply) => {
      const [localData, remote] = await Promise.all([
        Promise.resolve(getServiceData()),
        getRemoteRelease(),
      ]);
      if (remote && (!localData || isNewerSemver(remote.version, DEFAULT_SERVICE_VERSION))) {
        return reply.status(200).send(remote);
      }
      if (!localData) {
        return reply.status(404).send({
          statusCode: 404,
          code: 'SERVICE_BINARY_NOT_FOUND',
          message: 'SnapPrint native Windows print service binary is not available on this server.',
        });
      }
      const host = request.headers.host || 'localhost:3001';
      const proto = request.headers['x-forwarded-proto'] || 'http';
      return reply.status(200).send({
        version: DEFAULT_SERVICE_VERSION,
        binaryName: DEFAULT_SERVICE_BINARY_NAME,
        downloadUrl: `${proto}://${host}/downloads/windows-service/${DEFAULT_SERVICE_BINARY_NAME}`,
        sha256: localData.sha256,
        sizeBytes: localData.sizeBytes,
        releaseDate: localData.releaseDate,
      });
    }
  );

  const handleDownload = async (_request: FastifyRequest, reply: FastifyReply) => {
    const [localData, remote] = await Promise.all([
      Promise.resolve(getServiceData()),
      getRemoteRelease(),
    ]);
    if (remote && (!localData || isNewerSemver(remote.version, DEFAULT_SERVICE_VERSION))) {
      return reply.redirect(remote.downloadUrl, 302);
    }
    if (!localData) {
      return reply.redirect(DEFAULT_SERVICE_RELEASE_URL, 302);
    }
    return reply
      .header('Content-Type', 'application/vnd.microsoft.portable-executable')
      .header('Content-Disposition', `attachment; filename="${DEFAULT_SERVICE_BINARY_NAME}"`)
      .header('ETag', `"${localData.sha256}"`)
      .status(200)
      .send(localData.buffer);
  };

  app.get('/downloads/windows-service', handleDownload);
  app.get('/downloads/windows-service/latest', handleDownload);
  app.get('/downloads/windows-service/SnapPrintService.exe', handleDownload);
  app.get(`/downloads/windows-service/${DEFAULT_SERVICE_BINARY_NAME}`, handleDownload);
}
