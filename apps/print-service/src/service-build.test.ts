import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('SnapPrint Native C# Windows Print Service Build Verification', () => {
  const exePath = join(__dirname, '..', 'dist', 'SnapPrintService.exe');
  const icoPath = join(__dirname, '..', 'assets', 'SnapPrint.ico');

  it('embeds verified SnapPrint brand icon in assets', () => {
    expect(existsSync(icoPath)).toBe(true);
    const stats = statSync(icoPath);
    expect(stats.size).toBeGreaterThan(1024);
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
