import { describe, expect, it } from 'vitest';
import { AuthApiError } from './auth-client.js';
import {
  classifyEmailChangeError,
  validateAndBuildUserProfilePayload,
  validateEmailChangeOtp,
  validateNewEmailChangeInput,
  validateUserProfileFields,
} from './user-profile-validation.js';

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

  it('maps user profile and email change validation errors to specific fields and OTP recovery hints', () => {
    const fieldRes = validateUserProfileFields({ name: '  ', phone: '12345' });
    expect(fieldRes.ok).toBe(false);
    if (!fieldRes.ok) {
      expect(fieldRes.fieldErrors.name).toBe('Full name is required.');
      expect(fieldRes.fieldErrors.phone).toBeTruthy();
    }

    expect(validateEmailChangeOtp('123').ok).toBe(false);
    expect(validateEmailChangeOtp('123456')).toEqual({ ok: true, code: '123456' });

    expect(validateNewEmailChangeInput('owner@shop.in', 'OWNER@shop.in').ok).toBe(false);
    expect(validateNewEmailChangeInput('owner@shop.in', 'new@shop.in')).toEqual({
      ok: true,
      normalizedEmail: 'new@shop.in',
    });

    const expiredErr = classifyEmailChangeError(
      new AuthApiError('OTP has expired', 400, 'OTP_EXPIRED'),
      'OTP has expired',
      'otp'
    );
    expect(expiredErr.field).toBe('otp');
    expect(expiredErr.text).toContain('Please request a new code below.');

    const rateErr = classifyEmailChangeError(
      new AuthApiError('Too many requests', 429, 'RATE_LIMITED'),
      'Too many requests',
      'otp'
    );
    expect(rateErr.field).toBe('form');
  });
});
