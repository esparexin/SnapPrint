import { describe, expect, it } from 'vitest';
import { normalizeAddress, validatePincode } from './address-validator.js';

describe('Address Domain Validator', () => {
  it('validates 6-digit pincode format', () => {
    expect(validatePincode('560001')).toBe(true);
    expect(validatePincode(' 560001 ')).toBe(true);
    expect(validatePincode('56001')).toBe(false);
    expect(validatePincode('5600011')).toBe(false);
    expect(validatePincode('abc123')).toBe(false);
  });

  it('normalizes address fields and defaults country to India', () => {
    const raw = {
      addressLine1: '  #12, 1st Cross  ',
      addressLine2: '  Indiranagar  ',
      city: '  Bengaluru ',
      state: ' Karnataka ',
      pincode: ' 560038 ',
    };

    const normalized = normalizeAddress(raw);
    expect(normalized.addressLine1).toBe('#12, 1st Cross');
    expect(normalized.addressLine2).toBe('Indiranagar');
    expect(normalized.city).toBe('Bengaluru');
    expect(normalized.state).toBe('Karnataka');
    expect(normalized.pincode).toBe('560038');
    expect(normalized.country).toBe('India');
  });
});
