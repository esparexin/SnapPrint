import { describe, expect, it } from 'vitest';
import { CustomPaperSizeSummary } from '@snapprint/contracts';
import {
  formatCompactFilename,
  getPaperSizeButtonLabel,
  resolveFormatLabel,
  resolveStudioContextLabel,
} from './format-size-label.js';

describe('Format Size Label Resolver (@snapprint/domain)', () => {
  const customSummaries: CustomPaperSizeSummary[] = [
    { id: 'cps_poster_12x18', name: '12x18 Poster', width: 12, height: 18, unit: 'in' },
    { id: 'cps_unknown', name: 'Unknown', width: 10, height: 10, unit: 'in' },
  ];

  it('resolves standard paper sizes to uppercase format', () => {
    expect(resolveFormatLabel('A4')).toBe('A4');
    expect(resolveFormatLabel('A3')).toBe('A3');
    expect(resolveFormatLabel('legal')).toBe('LEGAL');
    expect(resolveFormatLabel('letter')).toBe('LETTER');
  });

  it('resolves custom sizes from custom summaries lookup', () => {
    expect(resolveFormatLabel('cps_poster_12x18', customSummaries)).toBe('12x18 Poster');
    expect(resolveFormatLabel('cps_unknown', customSummaries)).toBe('Unknown');
  });

  it('formats custom size names when summary is absent', () => {
    expect(resolveFormatLabel('cps_poster_12x18')).toBe('Poster 12x18');
    expect(resolveFormatLabel('cps_1234567890abcdef')).toBe('Custom Size');
  });

  it('prefers explicit paperSizeLabel or paperSizeMeta over opaque cps_* IDs', () => {
    expect(resolveFormatLabel('cps_1234567890abcdef', undefined, 'Glossy 13x19')).toBe(
      'Glossy 13x19'
    );
    expect(resolveFormatLabel('cps_1234567890abcdef', undefined, { name: 'A3 Heavy' })).toBe(
      'A3 Heavy'
    );
  });

  it('resolves studio context labels without leaking raw studio IDs', () => {
    expect(resolveStudioContextLabel('platform_scope')).toBe('Platform Administration');
    expect(resolveStudioContextLabel(null)).toBe('Unassigned');
    expect(resolveStudioContextLabel('std_123', 'Vikram Xerox')).toBe('Vikram Xerox');
    expect(resolveStudioContextLabel('std_123', null)).toBe('Unknown Shop');
  });

  it('resolves button labels using display names dictionary and custom maps', () => {
    expect(getPaperSizeButtonLabel('A4', true)).toBe('A4 (Standard)');
    expect(getPaperSizeButtonLabel('A4', false)).toBe('A4');
    const customMap = new Map([['cps_custom', 'Custom Glossy']]);
    expect(getPaperSizeButtonLabel('cps_custom', false, customMap)).toBe('Custom Glossy');
  });

  it('trims long filenames to compact stem characters while keeping extension', () => {
    expect(formatCompactFilename('sd.jpeg')).toBe('sd.jpeg');
    expect(formatCompactFilename('Untitled - December 15, 2026 at 09.13.38-3.pdf')).toBe(
      'Untitl….pdf'
    );
    expect(formatCompactFilename('Esparex-App-Icon-1024x1024.png')).toBe('Espare….png');
    expect(formatCompactFilename('longfilenamewithoutext')).toBe('longfi…');
  });
});
