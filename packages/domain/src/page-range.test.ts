import { describe, expect, it } from 'vitest';
import { parsePageRange, validateExplicitPageRange } from './page-range.js';

describe('Page Range Domain Logic', () => {
  it('parses "all" or empty string to all document pages', () => {
    expect(parsePageRange('all', 5)).toEqual({
      valid: true,
      pages: [1, 2, 3, 4, 5],
    });
    expect(parsePageRange('', 3)).toEqual({
      valid: true,
      pages: [1, 2, 3],
    });
  });

  it('parses single pages and hyphenated ranges', () => {
    const result = parsePageRange('1-3, 5, 7-8', 10);
    expect(result.valid).toBe(true);
    expect(result.pages).toEqual([1, 2, 3, 5, 7, 8]);
  });

  it('de-duplicates and sorts page numbers', () => {
    const result = parsePageRange('5, 2-4, 3, 1', 10);
    expect(result.valid).toBe(true);
    expect(result.pages).toEqual([1, 2, 3, 4, 5]);
  });

  it('rejects reversed ranges', () => {
    const result = parsePageRange('5-2', 10);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('Reversed');
  });

  it('rejects page numbers exceeding total pages', () => {
    const result = parsePageRange('1-12', 10);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('exceeds total document page count');
  });

  it('rejects zero or negative page numbers', () => {
    const result = parsePageRange('0-3', 10);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('1 or greater');
  });

  it('rejects malformed syntax or invalid characters', () => {
    const result = parsePageRange('1-3; delete from orders', 10);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('invalid characters');
  });

  it('requires explicit confirmation via validateExplicitPageRange while supporting all, 1, 1-5, and 1,3,5', () => {
    expect(validateExplicitPageRange('', 5)).toEqual({
      valid: false,
      isEmpty: true,
      pages: [],
      error: 'Select the pages you want to print.',
    });
    expect(validateExplicitPageRange('all', 5)).toEqual({
      valid: true,
      isEmpty: false,
      pages: [1, 2, 3, 4, 5],
      error: undefined,
    });
    expect(validateExplicitPageRange('1', 5).pages).toEqual([1]);
    expect(validateExplicitPageRange('1-3', 5).pages).toEqual([1, 2, 3]);
    expect(validateExplicitPageRange('1,3,5', 5).pages).toEqual([1, 3, 5]);
    expect(validateExplicitPageRange('1-8', 5).valid).toBe(false);
  });
});
