import { writeFileSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import fastify, { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_SERVICE_BINARY_NAME,
  nativeServiceDownloadRoutes,
} from './native-service-download-routes.js';

describe('Native Windows Print Service Download Routes', () => {
  let app: FastifyInstance;
  let tempExePath: string;

  beforeEach(() => {
    app = fastify({ logger: false });
    tempExePath = join(tmpdir(), `test-service-${Date.now()}.exe`);
  });

  afterEach(async () => {
    await app.close();
    try {
      unlinkSync(tempExePath);
    } catch {
      // Ignore if file was not created or already unlinked
    }
  });

  it('GET /downloads/windows-service/metadata returns 404 when service binary is not on disk', async () => {
    await app.register(nativeServiceDownloadRoutes, {
      servicePath: join(tmpdir(), 'non-existent-service.exe'),
    });

    const res = await app.inject({
      method: 'GET',
      url: '/downloads/windows-service/metadata',
    });

    expect(res.statusCode).toBe(404);
    const body = res.json();
    expect(body.code).toBe('SERVICE_BINARY_NOT_FOUND');
  });

  it('GET /downloads/windows-service redirects to verified GitHub release when binary is missing', async () => {
    await app.register(nativeServiceDownloadRoutes, {
      servicePath: join(tmpdir(), 'missing-binary.exe'),
    });

    const res = await app.inject({
      method: 'GET',
      url: '/downloads/windows-service',
    });

    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toContain('https://github.com/esparexin/SnapPrint/releases');
  });

  it('GET /downloads/windows-service/metadata returns valid metadata and headers when present', async () => {
    // Write fake PE header ('MZ' = 0x4D, 0x5A) followed by padding > 1024 bytes
    const buf = Buffer.alloc(2048, 0);
    buf[0] = 0x4d;
    buf[1] = 0x5a;
    writeFileSync(tempExePath, buf);

    await app.register(nativeServiceDownloadRoutes, { servicePath: tempExePath });

    const res = await app.inject({
      method: 'GET',
      url: '/downloads/windows-service/metadata',
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.binaryName).toBe(DEFAULT_SERVICE_BINARY_NAME);
    expect(body.sizeBytes).toBe(2048);
    expect(body.sha256).toBeDefined();
    expect(body.downloadUrl).toContain(`/downloads/windows-service/${DEFAULT_SERVICE_BINARY_NAME}`);
  });

  it('GET /downloads/windows-service streams binary with correct content-type and disposition', async () => {
    const buf = Buffer.alloc(2048, 0xaa);
    buf[0] = 0x4d;
    buf[1] = 0x5a;
    writeFileSync(tempExePath, buf);

    await app.register(nativeServiceDownloadRoutes, { servicePath: tempExePath });

    for (const url of [
      '/downloads/windows-service',
      '/downloads/windows-service/SnapPrintService.exe',
      `/downloads/windows-service/${DEFAULT_SERVICE_BINARY_NAME}`,
    ]) {
      const res = await app.inject({
        method: 'GET',
        url,
      });

      expect(res.statusCode).toBe(200);
      expect(res.headers['content-type']).toBe('application/vnd.microsoft.portable-executable');
      expect(res.headers['content-disposition']).toContain(
        `attachment; filename="${DEFAULT_SERVICE_BINARY_NAME}"`
      );
      expect(res.rawPayload.length).toBe(2048);
    }
  });

  it('prefers newer remote GitHub release for metadata and 302 download redirect', async () => {
    const buf = Buffer.alloc(2048, 0xaa);
    buf[0] = 0x4d;
    buf[1] = 0x5a;
    writeFileSync(tempExePath, buf);

    const remoteUrl =
      'https://github.com/esparexin/SnapPrint/releases/download/v9.9.9/SnapPrintService.exe';
    await app.register(nativeServiceDownloadRoutes, {
      servicePath: tempExePath,
      allowRemoteRelease: true,
      fetchLatestRelease: async () => ({
        version: '9.9.9',
        binaryName: 'SnapPrintService.exe',
        downloadUrl: remoteUrl,
        sha256: 'deadbeef',
        sizeBytes: 65000,
        releaseDate: '2026-12-01T10:00:00.000Z',
      }),
    });

    const metaRes = await app.inject({
      method: 'GET',
      url: '/downloads/windows-service/metadata',
    });
    expect(metaRes.statusCode).toBe(200);
    expect(metaRes.json().version).toBe('9.9.9');
    expect(metaRes.json().downloadUrl).toBe(remoteUrl);

    const dlRes = await app.inject({
      method: 'GET',
      url: '/downloads/windows-service/SnapPrintService.exe',
    });
    expect(dlRes.statusCode).toBe(302);
    expect(dlRes.headers.location).toBe(remoteUrl);
  });
});
