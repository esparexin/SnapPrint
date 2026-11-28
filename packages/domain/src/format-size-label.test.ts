import { describe, expect, it } from 'vitest';
import { CustomPaperSizeSummary } from '@snapprint/contracts';
import {
  getPaperSizeButtonLabel,
  PAPER_SIZE_DISPLAY_NAMES,
  resolveFormatLabel,
} from './format-size-label.js';

describe('Format Size Label Resolver (@snapprint/domain)', () => {
  const customSummaries: CustomPaperSizeSummary[] = [
    { id: 'cps_poster_12x18', name: '12x18 Poster', printerId: 'prn_1' },
    { id: 'cps_unknown', name: 'Unknown', printerId: 'prn_1' },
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

  it('resolves button labels using display names dictionary and custom maps', () => {
    expect(getPaperSizeButtonLabel('A4', true)).toBe('A4 (Standard)');
    expect(getPaperSizeButtonLabel('A4', false)).toBe('A4');
    const customMap = new Map([['cps_custom', 'Custom Glossy']]);
    expect(getPaperSizeButtonLabel('cps_custom', false, customMap)).toBe('Custom Glossy');
  });
});
