import { z } from 'zod';

export const INDIAN_MOBILE_ERROR_MESSAGES = {
  required: 'Please enter your 10-digit mobile number.',
  invalid: 'Please enter a valid 10-digit mobile number.',
  invalidPrefix: 'Mobile number must start with 6, 7, 8, or 9.',
  repeated: 'Please enter a valid mobile number (repeated digits not allowed).',
  sequential: 'Please enter a valid mobile number (sequential numbers not allowed).',
} as const;

const SEQUENTIAL_MOBILE_NUMBERS = new Set(['0123456789', '1234567890', '9876543210', '8765432109']);

/**
 * Extracts national digits from a raw Indian mobile input (supports 10-digit, +91, 91, or 0 prefix).
 * Returns null if the input contains invalid characters or a non-+91 country code.
 */
export function extractIndianMobileDigits(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/[a-zA-Z]/.test(trimmed) || /[^\d+\s()-]/.test(trimmed)) {
    return null;
  }

  const compact = trimmed.replace(/[\s()-]/g, '');
  if (compact.includes('+')) {
    if (!/^\+91\d+$/.test(compact)) {
      return null;
    }
    return compact.slice(3);
  }

  if (!/^\d+$/.test(compact)) {
    return null;
  }
  if (compact.length === 12 && compact.startsWith('91') && /^[6-9]/.test(compact.slice(2))) {
    return compact.slice(2);
  }
  if (compact.length === 11 && compact.startsWith('0') && /^[6-9]/.test(compact.slice(1))) {
    return compact.slice(1);
  }
  return compact;
}

/**
 * Sanitizes interactive mobile input (typing, paste, or browser autofill) to at most 10 national digits.
 */
export function sanitizeIndianMobileInput(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('+91')) {
    return trimmed.slice(3).replace(/\D/g, '').slice(0, 10);
  }
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]/.test(digits.slice(2))) {
    return digits.slice(2, 12);
  }
  if (digits.length === 11 && digits.startsWith('0') && /^[6-9]/.test(digits.slice(1))) {
    return digits.slice(1, 11);
  }
  return digits.slice(0, 10);
}

/**
 * Validates an Indian 10-digit mobile number (with optional +91 prefix).
 * Disallows alphabets, symbols, repeated digits (e.g. 0000000000),
 * and sequential digits (e.g. 1234567890, 9876543210).
 */
export function validateIndianMobile(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return INDIAN_MOBILE_ERROR_MESSAGES.required;
  }
  const digits = extractIndianMobileDigits(trimmed);
  if (!digits || digits.length !== 10) {
    return INDIAN_MOBILE_ERROR_MESSAGES.invalid;
  }
  if (!/^[6-9]/.test(digits)) {
    return INDIAN_MOBILE_ERROR_MESSAGES.invalidPrefix;
  }
  if (/^(\d)\1{9}$/.test(digits)) {
    return INDIAN_MOBILE_ERROR_MESSAGES.repeated;
  }
  if (SEQUENTIAL_MOBILE_NUMBERS.has(digits)) {
    return INDIAN_MOBILE_ERROR_MESSAGES.sequential;
  }
  return null;
}

export function validateOptionalIndianMobile(raw?: string | null): string | null {
  if (!raw || !raw.trim()) {
    return null;
  }
  return validateIndianMobile(raw);
}

export function normalizeIndianMobile10(raw: string): string {
  const extracted = extractIndianMobileDigits(raw);
  if (extracted !== null) {
    return extracted;
  }
  return raw.replace(/\D/g, '');
}

export function formatIndianMobileE164(raw: string): string {
  const digits = normalizeIndianMobile10(raw);
  return `+91${digits}`;
}

function parseIndianMobile10OrFail(raw: string, ctx: z.RefinementCtx): string {
  const digits = extractIndianMobileDigits(raw);
  if (!digits || !/^[6-9]\d{9}$/.test(digits)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: INDIAN_MOBILE_ERROR_MESSAGES.invalid,
    });
    return z.NEVER;
  }
  return digits;
}

export const IndianMobile10Schema = z.string().trim().transform(parseIndianMobile10OrFail);

export const OptionalIndianMobile10Schema = z
  .string()
  .transform((val, ctx) => {
    const trimmed = val.trim();
    if (!trimmed) return undefined;
    return parseIndianMobile10OrFail(trimmed, ctx);
  })
  .optional();

export const ClearableIndianMobile10Schema = z
  .string()
  .transform((val, ctx) => {
    const trimmed = val.trim();
    if (!trimmed) return '';
    return parseIndianMobile10OrFail(trimmed, ctx);
  })
  .optional();

export const IndianMobileE164Schema = IndianMobile10Schema.transform((digits) => `+91${digits}`);

export const OptionalIndianMobileE164Schema = z
  .string()
  .transform((val, ctx) => {
    const trimmed = val.trim();
    if (!trimmed) return undefined;
    return `+91${parseIndianMobile10OrFail(trimmed, ctx)}`;
  })
  .optional();

export const NullableIndianMobileE164Schema = z
  .string()
  .nullable()
  .transform((val, ctx) => {
    if (val === null) return null;
    const trimmed = val.trim();
    if (!trimmed) return null;
    return `+91${parseIndianMobile10OrFail(trimmed, ctx)}`;
  })
  .optional();
