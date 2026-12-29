import { describe, expect, it } from 'vitest';
import { validateAndBuildUserProfilePayload } from './user-profile-validation.js';

describe('validateAndBuildUserProfilePayload', () => {
  it('accepts +91 E.164 and 10-digit Indian mobile numbers and normalizes to E.164', () => {
    expect(validateAndBuildUserProfilePayload({ name: 'Rajesh', phone: '+919876512340' })).toEqual({
      ok: true,
      payload: { name: 'Rajesh', phone: '+919876512340' },
    });

    expect(validateAndBuildUserProfilePayload({ name: 'Rajesh', phone: '9876512340' })).toEqual({
      ok: true,
      payload: { name: 'Rajesh', phone: '+919876512340' },
    });
  });

  it('clears optional phone to null when empty', () => {
    expect(validateAndBuildUserProfilePayload({ name: 'Rajesh', phone: '   ' })).toEqual({
      ok: true,
      payload: { name: 'Rajesh', phone: null },
    });
  });

  it('rejects invalid phone numbers consistently', () => {
    const res = validateAndBuildUserProfilePayload({ name: 'Rajesh', phone: '12345' });
    expect(res.ok).toBe(false);
  });
});
