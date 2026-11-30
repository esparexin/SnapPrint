import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

export interface NativeServiceDownloadOptions {
  servicePath?: string;
}

export const DEFAULT_SERVICE_VERSION = '0.1.7';
export const DEFAULT_SERVICE_BINARY_NAME = 'SnapPrintService.exe' as const;
export const DEFAULT_SERVICE_RELEASE_URL =
  'https://github.com/esparexin/SnapPrint/releases/download/v0.1.7/SnapPrintService.exe';

export async function nativeServiceDownloadRoutes(
  app: FastifyInstance,
  opts?: NativeServiceDownloadOptions
): Promise<void> {
  const resolveServicePath = (): string => {
    if (opts?.servicePath) return opts.servicePath;
    if (process.env.PRINT_SERVICE_BINARY_PATH) return process.env.PRINT_SERVICE_BINARY_PATH;

    const candidates = [
      join(process.cwd(), 'apps', 'print-service', 'bin', DEFAULT_SERVICE_BINARY_NAME),
      join(process.cwd(), 'apps', 'print-service', 'dist', DEFAULT_SERVICE_BINARY_NAME),
      join(process.cwd(), '..', 'print-service', 'bin', DEFAULT_SERVICE_BINARY_NAME),
      join(process.cwd(), '..', 'print-service', 'dist', DEFAULT_SERVICE_BINARY_NAME),
      join(import.meta.dirname, '..', '..', 'print-service', 'bin', DEFAULT_SERVICE_BINARY_NAME),
      join(import.meta.dirname, '..', '..', 'print-service', 'dist', DEFAULT_SERVICE_BINARY_NAME),
      join(
        import.meta.dirname,
        '..',
        '..',
        '..',
        'print-service',
        'bin',
        DEFAULT_SERVICE_BINARY_NAME
      ),
      join(
        import.meta.dirname,
        '..',
        '..',
        '..',
        'print-service',
        'dist',
        DEFAULT_SERVICE_BINARY_NAME
      ),
    ];

    for (const c of candidates) {
      if (existsSync(c)) return c;
    }
    return candidates[0];
  };

  const getServiceData = (): {
    buffer: Buffer;
    sizeBytes: number;
    sha256: string;
    releaseDate: string;
  } | null => {
    const p = resolveServicePath();
    if (!existsSync(p)) return null;

    const stats = statSync(p);
    if (stats.size < 1024) return null;

    const buffer = readFileSync(p);
    // Validate PE "MZ" header
    if (buffer.length < 2 || buffer[0] !== 0x4d || buffer[1] !== 0x5a) {
      return null;
    }

    const sha256 = createHash('sha256').update(buffer).digest('hex');
    return { buffer, sizeBytes: stats.size, sha256, releaseDate: stats.mtime.toISOString() };
  };

  app.get(
    '/downloads/windows-service/metadata',
    async (request: FastifyRequest, reply: FastifyReply) => {
      const data = getServiceData();
      if (!data) {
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
        sha256: data.sha256,
        sizeBytes: data.sizeBytes,
        releaseDate: data.releaseDate,
      });
    }
  );

  const handleDownload = async (_request: FastifyRequest, reply: FastifyReply) => {
    const data = getServiceData();
    if (!data) {
      return reply.redirect(DEFAULT_SERVICE_RELEASE_URL, 302);
    }

    return reply
      .header('Content-Type', 'application/vnd.microsoft.portable-executable')
      .header('Content-Disposition', `attachment; filename="${DEFAULT_SERVICE_BINARY_NAME}"`)
      .header('ETag', `"${data.sha256}"`)
      .status(200)
      .send(data.buffer);
  };

  app.get('/downloads/windows-service', handleDownload);
  app.get('/downloads/windows-service/latest', handleDownload);
  app.get(`/downloads/windows-service/${DEFAULT_SERVICE_BINARY_NAME}`, handleDownload);
}
