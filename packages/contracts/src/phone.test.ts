import { describe, expect, it } from 'vitest';
import {
  ClearableIndianMobile10Schema,
  IndianMobile10Schema,
  IndianMobileE164Schema,
  NullableIndianMobileE164Schema,
  OptionalIndianMobile10Schema,
  OptionalIndianMobileE164Schema,
  extractIndianMobileDigits,
  formatIndianMobileE164,
  normalizeIndianMobile10,
  sanitizeIndianMobileInput,
  validateIndianMobile,
  validateOptionalIndianMobile,
} from './phone.js';

describe('Canonical Indian Mobile Phone Contracts (@snapprint/contracts)', () => {
  it('extracts 10 national digits from raw, +91, 91, and 0-prefixed Indian inputs', () => {
    expect(extractIndianMobileDigits('9876512340')).toBe('9876512340');
    expect(extractIndianMobileDigits('+919876512340')).toBe('9876512340');
    expect(extractIndianMobileDigits('+91 98765-12340')).toBe('9876512340');
    expect(extractIndianMobileDigits('919876512340')).toBe('9876512340');
    expect(extractIndianMobileDigits('09876512340')).toBe('9876512340');
    expect(extractIndianMobileDigits('+14155552671')).toBeNull();
    expect(extractIndianMobileDigits('98765abc40')).toBeNull();
  });

  it('sanitizes live input and pasted values without stripping valid 91-prefixed 10-digit numbers', () => {
    expect(sanitizeIndianMobileInput('9123456789')).toBe('9123456789');
    expect(sanitizeIndianMobileInput('+91 91234 56789')).toBe('9123456789');
    expect(sanitizeIndianMobileInput('919123456789')).toBe('9123456789');
    expect(sanitizeIndianMobileInput('09123456789')).toBe('9123456789');
    expect(sanitizeIndianMobileInput('98-765-12340')).toBe('9876512340');
  });

  it('validates +91-prefixed and 10-digit Indian mobile numbers consistently', () => {
    expect(validateIndianMobile('+919876512340')).toBeNull();
    expect(validateIndianMobile('9876512340')).toBeNull();
    expect(validateOptionalIndianMobile('+91 98765 12340')).toBeNull();
    expect(formatIndianMobileE164('+91 98765 12340')).toBe('+919876512340');
    expect(normalizeIndianMobile10('+919876512340')).toBe('9876512340');
  });

  it('normalizes 10-digit and E.164 schemas across required, optional, clearable, and nullable variants', () => {
    expect(IndianMobile10Schema.parse('+91 98765 12340')).toBe('9876512340');
    expect(IndianMobile10Schema.safeParse('1234567890').success).toBe(false);
    expect(IndianMobile10Schema.safeParse('abcdefghij').success).toBe(false);

    expect(OptionalIndianMobile10Schema.parse(undefined)).toBeUndefined();
    expect(OptionalIndianMobile10Schema.parse('   ')).toBeUndefined();
    expect(OptionalIndianMobile10Schema.parse('+919876512340')).toBe('9876512340');

    expect(ClearableIndianMobile10Schema.parse(undefined)).toBeUndefined();
    expect(ClearableIndianMobile10Schema.parse('')).toBe('');
    expect(ClearableIndianMobile10Schema.parse('+91 98765 12340')).toBe('9876512340');

    expect(IndianMobileE164Schema.parse('9876512340')).toBe('+919876512340');
    expect(OptionalIndianMobileE164Schema.parse('')).toBeUndefined();
    expect(OptionalIndianMobileE164Schema.parse('9876512340')).toBe('+919876512340');

    expect(NullableIndianMobileE164Schema.parse(undefined)).toBeUndefined();
    expect(NullableIndianMobileE164Schema.parse(null)).toBeNull();
    expect(NullableIndianMobileE164Schema.parse('  ')).toBeNull();
    expect(NullableIndianMobileE164Schema.parse('9876512340')).toBe('+919876512340');
    expect(NullableIndianMobileE164Schema.parse('+91 98765 12340')).toBe('+919876512340');
    expect(NullableIndianMobileE164Schema.safeParse('12345').success).toBe(false);
  });
});
