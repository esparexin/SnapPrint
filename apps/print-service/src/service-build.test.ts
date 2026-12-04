import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('SnapPrint Native C# Windows Print Service Build Verification', () => {
  const exePath = join(__dirname, '..', 'dist', 'SnapPrintService.exe');
  const icoPath = join(__dirname, '..', 'assets', 'SnapPrint.ico');

  it('embeds verified SnapPrint brand icon in assets with DIB entries and transparent corners', () => {
    expect(existsSync(icoPath)).toBe(true);
    const stats = statSync(icoPath);
    expect(stats.size).toBeGreaterThan(1024);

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
        // Windows / .NET WinForms requires uncompressed BITMAPINFOHEADER (size 40), not raw PNG
        expect(ico.readUInt32LE(dataOff)).toBe(40);
        expect(ico.readUInt16LE(dataOff + 14)).toBe(32);
        // Verify bottom-up 32bpp DIB top-left corner is transparent (alpha=0) and center is opaque
        const topLeftAlpha = ico[dataOff + 40 + (w - 1) * w * 4 + 3];
        const centerAlpha = ico[dataOff + 40 + (Math.floor(w / 2) * w + Math.floor(w / 2)) * 4 + 3];
        expect(topLeftAlpha).toBe(0);
        expect(centerAlpha).toBe(255);
      }
    }
    expect(sizes).toContain(16);
    expect(sizes).toContain(32);
    expect(sizes).toContain(48);
    expect(sizes).toContain(256);

    for (const sz of [16, 20, 24, 32, 48]) {
      const pngPath = join(__dirname, '..', 'assets', `tray-icon-${sz}.png`);
      expect(existsSync(pngPath)).toBe(true);
    }
  });

  it('builds a lightweight standalone Windows executable under 1 megabyte', () => {
    if (process.platform !== 'win32' && !existsSync(exePath)) {
      // In non-Windows CI environments (e.g. Linux GitHub Actions), Windows PE binary is not built
      expect(true).toBe(true);
      return;
    }
    expect(existsSync(exePath)).toBe(true);
    const stats = statSync(exePath);
    // Executable must be ultra-lightweight (less than 1MB, typically ~50KB)
    expect(stats.size).toBeLessThan(1024 * 1024);
    expect(stats.size).toBeGreaterThan(10 * 1024);

    // Verify DOS/PE executable signature (MZ header)
    const buffer = readFileSync(exePath);
    expect(buffer[0]).toBe(0x4d); // 'M'
    expect(buffer[1]).toBe(0x5a); // 'Z'
  });
});
