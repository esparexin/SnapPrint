import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const serviceRoot = resolve(__dirname, '..');
const repoRoot = resolve(serviceRoot, '..', '..');

function computeBuildInputFingerprint(): string {
  const relFiles = [
    'package.json',
    'build.ps1',
    'assets/SnapPrint.ico',
    'assets/tray-icon-48.png',
    ...readdirSync(join(serviceRoot, 'src'))
      .filter((f) => f.endsWith('.cs'))
      .map((f) => `src/${f}`),
  ]
    .filter((rel) => existsSync(join(serviceRoot, rel)))
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  const hash = createHash('sha256');
  for (const rel of relFiles) {
    hash.update(Buffer.from(`${rel}\n`, 'utf8'));
    const abs = join(serviceRoot, rel);
    if (/\.(cs|json|ps1)$/.test(rel)) {
      const txt = readFileSync(abs, 'utf8')
        .replace(/^\uFEFF/, '')
        .replace(/\r\n/g, '\n');
      hash.update(Buffer.from(txt, 'utf8'));
    } else {
      hash.update(readFileSync(abs));
    }
    hash.update(Buffer.from('\n', 'utf8'));
  }
  return hash.digest('hex');
}

function readEmbeddedProductVersion(buf: Buffer): string | null {
  const key = Buffer.from('ProductVersion', 'utf16le');
  const keyIdx = buf.indexOf(key);
  if (keyIdx === -1) return null;
  let pos = keyIdx + key.length;
  while (pos + 1 < buf.length && buf.readUInt16LE(pos) === 0) pos += 2;
  const chars: string[] = [];
  while (pos + 1 < buf.length) {
    const code = buf.readUInt16LE(pos);
    if (code === 0) break;
    chars.push(String.fromCharCode(code));
    pos += 2;
  }
  return chars.join('').trim();
}

function validateArtifactConsistency(input: {
  expectedVersion: string;
  expectedFingerprint: string;
  binBuf: Buffer;
  distBuf?: Buffer;
  sources: { selfUpdater: string; apiRoutes: string; nextConfig: string; printerClient: string };
}): void {
  if (input.binBuf.length <= 10 * 1024 || input.binBuf.length >= 1024 * 1024) {
    throw new Error('BINARY_SIZE_INVALID');
  }
  if (input.binBuf[0] !== 0x4d || input.binBuf[1] !== 0x5a) {
    throw new Error('BINARY_PE_HEADER_INVALID');
  }
  if (readEmbeddedProductVersion(input.binBuf) !== input.expectedVersion) {
    throw new Error('BINARY_VERSION_MISMATCH');
  }
  const fpToken = Buffer.from(`build-input-sha256:${input.expectedFingerprint}`, 'utf16le');
  if (!input.binBuf.includes(fpToken)) {
    throw new Error('STALE_SOURCE_FINGERPRINT');
  }
  if (input.distBuf) {
    const hDist = createHash('sha256').update(input.distBuf).digest('hex');
    const hBin = createHash('sha256').update(input.binBuf).digest('hex');
    if (hDist !== hBin) throw new Error('DIST_BIN_CHECKSUM_MISMATCH');
  }
  if (
    !input.sources.selfUpdater.includes(`return "${input.expectedVersion}";`) ||
    !input.sources.apiRoutes.includes(`return '${input.expectedVersion}';`) ||
    !input.sources.nextConfig.includes(`return '${input.expectedVersion}';`) ||
    !input.sources.printerClient.includes(
      `process.env.NEXT_PUBLIC_SERVICE_VERSION || '${input.expectedVersion}'`
    )
  ) {
    throw new Error('VERSION_FALLBACK_PARITY_MISMATCH');
  }
}

describe('SnapPrint Native C# Windows Print Service Build Verification', () => {
  const exePath = join(serviceRoot, 'dist', 'SnapPrintService.exe');
  const binExePath = join(serviceRoot, 'bin', 'SnapPrintService.exe');
  const icoPath = join(serviceRoot, 'assets', 'SnapPrint.ico');

  function loadRepoInputs() {
    const pkg = JSON.parse(readFileSync(join(serviceRoot, 'package.json'), 'utf8')) as {
      version: string;
    };
    return {
      expectedVersion: pkg.version.trim(),
      expectedFingerprint: computeBuildInputFingerprint(),
      binBuf: readFileSync(binExePath),
      distBuf: existsSync(exePath) ? readFileSync(exePath) : undefined,
      sources: {
        selfUpdater: readFileSync(join(serviceRoot, 'src', 'SelfUpdater.cs'), 'utf8'),
        apiRoutes: readFileSync(
          join(repoRoot, 'apps', 'api', 'src', 'native-service-download-routes.ts'),
          'utf8'
        ),
        nextConfig: readFileSync(join(repoRoot, 'apps', 'web', 'next.config.ts'), 'utf8'),
        printerClient: readFileSync(
          join(repoRoot, 'apps', 'web', 'src', 'printer-client.ts'),
          'utf8'
        ),
      },
    };
  }

  it('embeds verified SnapPrint brand icon in assets with DIB entries and transparent corners', () => {
    expect(existsSync(icoPath)).toBe(true);
    expect(statSync(icoPath).size).toBeGreaterThan(1024);
    const ico = readFileSync(icoPath);
    const count = ico.readUInt16LE(4);
    expect(count).toBeGreaterThanOrEqual(4);
    const sizes: number[] = [];
    for (let i = 0; i < count; i++) {
      const off = 6 + i * 16;
      const w = ico[off] === 0 ? 256 : ico[off];
      const dataOff = ico.readUInt32LE(off + 12);
      sizes.push(w);
      if (w < 256) {
        expect(ico.readUInt32LE(dataOff)).toBe(40);
        expect(ico.readUInt16LE(dataOff + 14)).toBe(32);
        expect(ico[dataOff + 40 + (w - 1) * w * 4 + 3]).toBe(0);
        expect(ico[dataOff + 40 + (Math.floor(w / 2) * w + Math.floor(w / 2)) * 4 + 3]).toBe(255);
      }
    }
    expect(sizes).toEqual(expect.arrayContaining([16, 32, 48, 256]));
    for (const sz of [16, 20, 24, 32, 48]) {
      expect(existsSync(join(serviceRoot, 'assets', `tray-icon-${sz}.png`))).toBe(true);
    }
  });

  it('keeps committed bin/SnapPrintService.exe and dist binary synchronized with source fingerprint and version fallbacks', () => {
    expect(existsSync(binExePath)).toBe(true);
    const inputs = loadRepoInputs();
    expect(() => validateArtifactConsistency(inputs)).not.toThrow();
    if (process.env.REQUIRE_DIST_SERVICE_BINARY === '1') {
      expect(inputs.distBuf).toBeDefined();
    }
  });

  it('rejects stale source fingerprints, mismatched PE versions, invalid executables, dist/bin drift, and version fallback drift', () => {
    const valid = { ...loadRepoInputs(), distBuf: undefined };

    expect(() =>
      validateArtifactConsistency({ ...valid, expectedFingerprint: '0'.repeat(64) })
    ).toThrow('STALE_SOURCE_FINGERPRINT');

    const badVerBuf = Buffer.from(valid.binBuf);
    const pvKeyIdx = badVerBuf.indexOf(Buffer.from('ProductVersion', 'utf16le'));
    expect(pvKeyIdx).toBeGreaterThan(-1);
    const verIdx = badVerBuf.indexOf(Buffer.from(valid.expectedVersion, 'utf16le'), pvKeyIdx);
    expect(verIdx).toBeGreaterThan(-1);
    badVerBuf.write('9', verIdx, 'utf16le');
    expect(() => validateArtifactConsistency({ ...valid, binBuf: badVerBuf })).toThrow(
      'BINARY_VERSION_MISMATCH'
    );

    const nonPe = Buffer.alloc(32 * 1024, 0xaa);
    expect(() => validateArtifactConsistency({ ...valid, binBuf: nonPe })).toThrow(
      'BINARY_PE_HEADER_INVALID'
    );

    const driftedDist = Buffer.from(valid.binBuf);
    driftedDist[driftedDist.length - 1] ^= 0xff;
    expect(() => validateArtifactConsistency({ ...valid, distBuf: driftedDist })).toThrow(
      'DIST_BIN_CHECKSUM_MISMATCH'
    );

    expect(() =>
      validateArtifactConsistency({
        ...valid,
        sources: { ...valid.sources, nextConfig: "return '0.2.1';" },
      })
    ).toThrow('VERSION_FALLBACK_PARITY_MISMATCH');
  });
});
