import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const webAppDir = path.resolve(process.cwd(), 'apps/web/app');

describe('Self-hosted Plus Jakarta Sans font configuration', () => {
  it('loads Plus Jakarta Sans via next/font/local without external Google Fonts dependency', () => {
    const layoutSource = fs.readFileSync(path.join(webAppDir, 'layout.tsx'), 'utf8');
    expect(layoutSource).toContain("import localFont from 'next/font/local'");
    expect(layoutSource).not.toContain('next/font/google');
    expect(layoutSource).toContain("src: './fonts/plus-jakarta-sans-latin.woff2'");
    expect(layoutSource).toContain("weight: '400 700'");
    expect(layoutSource).toContain("variable: '--font-plus-jakarta'");
    expect(layoutSource).toContain("display: 'swap'");
  });

  it('bundles the official .woff2 font file, SIL OFL license, and centralized CSS variable', () => {
    const fontPath = path.join(webAppDir, 'fonts/plus-jakarta-sans-latin.woff2');
    const licensePath = path.join(webAppDir, 'fonts/OFL.txt');
    const globalsCss = fs.readFileSync(path.join(webAppDir, 'globals.css'), 'utf8');

    expect(fs.existsSync(fontPath)).toBe(true);
    expect(fs.statSync(fontPath).size).toBeGreaterThan(10_000);
    expect(fs.existsSync(licensePath)).toBe(true);
    expect(fs.readFileSync(licensePath, 'utf8')).toContain('SIL OPEN FONT LICENSE Version 1.1');
    expect(globalsCss).toContain("--font-family: var(--font-plus-jakarta), 'Plus Jakarta Sans'");
  });
});
