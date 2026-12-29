import React from 'react';
import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { OTP_LENGTH, z } from '@snapprint/contracts';
import { OtpInputStep } from '../app/components/otp-input-step.js';
import { OwnerAuthShell } from '../app/components/owner-auth-shell.js';
import { OwnerLoginOtpForm } from '../app/components/owner-login-otp-form.js';
import { OwnerRegisterDetailsStep } from '../app/components/owner-register-details-step.js';
import { OwnerRegisterForm } from '../app/components/owner-register-form.js';
import { extractAuthFormError } from '../app/hooks/use-otp-step.js';
import { AuthApiError } from './auth-client.js';

const renderHtml = untypedRenderToStaticMarkup as (el: React.ReactElement) => string;

describe('Unified OTP Verification UI/UX (PR 2)', () => {
  it('renders identical brand shell and status/edit baseline across sign-in and registration OTP steps', () => {
    const signInOtpHtml = renderHtml(
      React.createElement(OwnerAuthShell, {
        title: 'OTP Sign In',
        otpStatus: {
          prefix: 'OTP sent to',
          email: 'owner@printshop.in',
          editLabel: 'Edit email',
          onEdit: vi.fn(),
        },
        errorMessage: null,
        footerPrompt: 'New print store?',
        footerActionLabel: 'Register',
        onFooterAction: vi.fn(),
        children: React.createElement(OtpInputStep, {
          otpCode: '',
          onOtpCodeChange: vi.fn(),
          onSubmit: vi.fn(),
          onBack: vi.fn(),
          onResend: vi.fn(),
          cooldown: 45,
          isSubmitting: false,
          submitLabel: 'Sign In with Code',
          hideBack: true,
        }),
      })
    );

    const regOtpHtml = renderHtml(
      React.createElement(OwnerAuthShell, {
        title: 'Shop Registration',
        otpStatus: {
          prefix: 'Verification requested for',
          email: 'owner@printshop.in',
          editLabel: 'Edit registration details',
          onEdit: vi.fn(),
        },
        errorMessage: null,
        footerPrompt: 'Already registered?',
        footerActionLabel: 'Sign In',
        onFooterAction: vi.fn(),
        children: React.createElement(OtpInputStep, {
          otpCode: '',
          onOtpCodeChange: vi.fn(),
          onSubmit: vi.fn(),
          onBack: vi.fn(),
          onResend: vi.fn(),
          cooldown: 45,
          isSubmitting: false,
          submitLabel: 'Verify & Complete Registration',
          hideBack: true,
        }),
      })
    );

    for (const html of [signInOtpHtml, regOtpHtml]) {
      expect(html).toContain('/brand/snapprint-icon.png');
      expect(html).toContain('role="status"');
      expect(html).toContain('owner@printshop.in');
      expect(html).toContain('✎');
      expect(html).toContain('id="otp-code-input"');
      expect(html).toContain(`maxLength="${OTP_LENGTH}"`);
      expect(html).toContain('autoComplete="one-time-code"');
      expect(html).toContain('Resend in 45s');
    }

    expect(regOtpHtml).toContain('Verification requested for');
    expect(regOtpHtml).not.toContain('If this email is eligible');
    expect(regOtpHtml).not.toContain('Check your inbox and enter the code if you receive one.');
    expect(regOtpHtml).toContain('Verify &amp; Complete Registration');
    expect(signInOtpHtml).toContain('Sign In with Code');
  });

  it('renders initial login and registration steps with unified logo and footer chrome', () => {
    const loginHtml = renderHtml(
      React.createElement(OwnerLoginOtpForm, {
        onSuccess: vi.fn(),
        onSwitchToRegister: vi.fn(),
      })
    );
    const registerHtml = renderHtml(
      React.createElement(OwnerRegisterForm, {
        initialEmail: 'new@shop.in',
        onSuccess: vi.fn(),
        onSwitchToLogin: vi.fn(),
      })
    );

    expect(loginHtml).toContain('/brand/snapprint-icon.png');
    expect(loginHtml).toContain('OTP Sign In');
    expect(loginHtml).toContain('Send Login Code');
    expect(registerHtml).toContain('/brand/snapprint-icon.png');
    expect(registerHtml).toContain('Shop Registration');
    expect(registerHtml).toContain('Your Full Name');
    expect(registerHtml).toContain('Business Email');
    expect(registerHtml).toContain('new@shop.in');
    expect(registerHtml).toContain('Already registered?');
    expect(registerHtml).not.toContain('Mobile Number');
    expect(registerHtml).not.toContain('reg-phone');
    expect(registerHtml).not.toContain('+91');
  });

  it('extracts AuthApiError, ZodError, and fallback error messages consistently', () => {
    expect(extractAuthFormError(new AuthApiError('Invalid OTP', 400), 'Fallback')).toBe(
      'Invalid OTP'
    );
    const zodRes = z.string().min(6, 'Too short').safeParse('12');
    expect(zodRes.success).toBe(false);
    if (!zodRes.success) {
      expect(extractAuthFormError(zodRes.error, 'Fallback')).toBe('Too short');
    }
    expect(extractAuthFormError(new Error('opaque'), 'Fallback')).toBe('Fallback');
  });

  it('normalizes auth inputs, OTP paste attributes, and error retry controls onto responsive 44px classes', async () => {
    const [{ OperatorPortalStatus }, { PortalMembershipStatus }] = await Promise.all([
      import('../app/components/operator-portal-status.js'),
      import('../app/components/portal-membership-status.js'),
    ]);

    const otpHtml = renderHtml(
      React.createElement(OtpInputStep, {
        otpCode: '',
        onOtpCodeChange: vi.fn(),
        onSubmit: vi.fn(),
        onBack: vi.fn(),
        onResend: vi.fn(),
        cooldown: 0,
        isSubmitting: false,
        submitLabel: 'Sign In with Code',
      })
    );
    expect(otpHtml).toContain('portal-auth-otp-input');
    expect(otpHtml).toContain('portal-auth-primary-btn');
    expect(otpHtml).toContain('portal-auth-link-btn');

    const retryHtml = renderHtml(
      React.createElement(OperatorPortalStatus, {
        loading: false,
        sessionError: 'Network error',
        errorBanner: null,
        initialMode: 'email_otp',
        onRetry: vi.fn(),
        onAuthSuccess: vi.fn(),
      })
    );
    expect(retryHtml).toContain('Retry Connection');
    expect(retryHtml).toContain('sp-error-btn--primary');
    expect(retryHtml).not.toContain('portal-signout-btn');

    const membershipHtml = renderHtml(
      React.createElement(PortalMembershipStatus, {
        uiState: 'access_denied',
        selectedStudioId: 'std_1',
        onResetStudio: vi.fn(),
      })
    );
    expect(membershipHtml).toContain('sp-error-btn--primary');
  });

  it('renders centralized FormAlert in OwnerAuthShell and inline accessible field errors on OTP and registration steps', () => {
    const shellHtml = renderHtml(
      React.createElement(OwnerAuthShell, {
        title: 'OTP Sign In',
        errorMessage: 'Network unavailable.',
        footerPrompt: 'New print store?',
        footerActionLabel: 'Register',
        onFooterAction: vi.fn(),
        children: React.createElement('div', null),
      })
    );
    expect(shellHtml).toContain('sp-alert sp-alert--error');
    expect(shellHtml).toContain('Network unavailable.');

    const otpErrHtml = renderHtml(
      React.createElement(OtpInputStep, {
        otpCode: '12',
        onOtpCodeChange: vi.fn(),
        error: 'Verification code expired. Please request a new code below.',
        onSubmit: vi.fn(),
        onBack: vi.fn(),
        onResend: vi.fn(),
        cooldown: 0,
        isSubmitting: false,
        submitLabel: 'Sign In with Code',
      })
    );
    expect(otpErrHtml).toContain('id="otp-code-input-error"');
    expect(otpErrHtml).toContain('aria-invalid="true"');
    expect(otpErrHtml).toContain('aria-describedby="otp-code-input-error"');
    expect(otpErrHtml).toContain('Please request a new code below.');
    expect(otpErrHtml).not.toContain('disabled=""');

    const regDetailsHtml = renderHtml(
      React.createElement(OwnerRegisterDetailsStep, {
        name: '',
        setName: vi.fn(),
        email: 'bad',
        setEmail: vi.fn(),
        termsAccepted: false,
        setTermsAccepted: vi.fn(),
        privacyAccepted: false,
        setPrivacyAccepted: vi.fn(),
        fieldErrors: {
          name: 'Name must be at least 2 characters.',
          email: 'Invalid email address.',
          terms: 'Please accept the Terms of Service.',
          privacy: 'Please accept the Privacy Policy.',
        },
        isSubmitting: false,
        onSubmit: vi.fn(),
      })
    );
    expect(regDetailsHtml).toContain('id="reg-name-error"');
    expect(regDetailsHtml).toContain('id="reg-email-error"');
    expect(regDetailsHtml).toContain('id="reg-terms-error"');
    expect(regDetailsHtml).toContain('id="reg-privacy-error"');
    expect(regDetailsHtml).toContain('sp-check-row--invalid');
  });
});
