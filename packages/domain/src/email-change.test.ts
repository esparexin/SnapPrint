import { describe, expect, it } from 'vitest';
import {
  buildEmailChangeOtpContext,
  isAccountLockedOut,
  isMeaningfulOperatorActivity,
  maskEmailAddress,
  validateReplacementEmail,
} from './index.js';
import { hashOtpVerifier, verifyOtp } from './server.js';

describe('Email Change Domain Logic (@snapprint/domain)', () => {
  it('binds OTP verifiers strictly to intent, userId, challengeId, and email', () => {
    const ctx = buildEmailChangeOtpContext({
      intent: 'email_change_current',
      userId: 'usr_123',
      challengeId: 'ech_abc',
      email: 'Owner@Example.com ',
    });
    const verifier = hashOtpVerifier('482910', undefined, ctx);

    expect(verifyOtp('482910', verifier, ctx)).toBe(true);
    expect(
      verifyOtp(
        '482910',
        verifier,
        buildEmailChangeOtpContext({
          intent: 'email_change_new',
          userId: 'usr_123',
          challengeId: 'ech_abc',
          email: 'owner@example.com',
        })
      )
    ).toBe(false);
    expect(
      verifyOtp(
        '482910',
        verifier,
        buildEmailChangeOtpContext({
          intent: 'email_change_current',
          userId: 'usr_other',
          challengeId: 'ech_abc',
          email: 'owner@example.com',
        })
      )
    ).toBe(false);
  });

  it('validates replacement email differs from current email case-insensitively', () => {
    expect(validateReplacementEmail('owner@studio.com', ' OWNER@STUDIO.COM ')).toMatchObject({
      valid: false,
      code: 'SAME_EMAIL',
    });
    expect(validateReplacementEmail('owner@studio.com', ' Next@Studio.com ')).toEqual({
      valid: true,
      normalizedEmail: 'next@studio.com',
    });
  });

  it('masks email addresses safely', () => {
    expect(maskEmailAddress('owner@studio.com')).toBe('o***r@studio.com');
    expect(maskEmailAddress('ab@studio.com')).toBe('a***@studio.com');
  });

  it('evaluates account lockout accurately', () => {
    const now = new Date('2026-12-08T12:00:00.000Z');
    expect(isAccountLockedOut({ lockoutUntil: new Date('2026-12-08T12:10:00.000Z') }, 5, now)).toBe(
      true
    );
    expect(isAccountLockedOut({ lockoutUntil: new Date('2026-12-08T11:50:00.000Z') }, 5, now)).toBe(
      false
    );
    expect(isAccountLockedOut({ lockoutUntil: null, failedLoginAttempts: 5 }, 5, now)).toBe(true);
    expect(isAccountLockedOut({ lockoutUntil: null, failedLoginAttempts: 2 }, 5, now)).toBe(false);
  });

  it('does not treat email-change confirm as session-extending activity', () => {
    expect(isMeaningfulOperatorActivity('POST', '/auth/profile/email-change/confirm')).toBe(false);
  });
});
