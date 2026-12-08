import { describe, expect, it, vi } from 'vitest';
import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { User } from '@snapprint/contracts';
import { UserProfileFields } from '../app/components/user-profile-fields';
import { EmailChangeFlow } from '../app/components/email-change-flow';
import { UserAccountCloseModal } from '../app/components/user-account-close-modal';
import { AdminPortalHeader } from '../app/admin/admin-portal-header';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

describe('User Profile UI & Accessibility', () => {
  const sampleUser: User = {
    id: 'usr_op_123',
    email: 'operator@studio.com',
    name: 'Jane Doe',
    phone: '+919876543210',
    address: {
      addressLine1: 'Shop #12, Market Road',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560001',
      country: 'India',
    },
    status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-11-30T00:00:00.000Z',
  };

  it('renders personal details and address fields with bound labels for WCAG AA', () => {
    const html = renderToStaticMarkup(
      React.createElement(UserProfileFields, {
        name: sampleUser.name,
        setName: vi.fn(),
        email: sampleUser.email,
        phone: sampleUser.phone || '',
        setPhone: vi.fn(),
        addressLine1: sampleUser.address?.addressLine1 || '',
        setAddressLine1: vi.fn(),
        addressLine2: '',
        setAddressLine2: vi.fn(),
        city: sampleUser.address?.city || '',
        setCity: vi.fn(),
        state: sampleUser.address?.state || '',
        setState: vi.fn(),
        pincode: sampleUser.address?.pincode || '',
        setPincode: vi.fn(),
        saving: false,
        onStartEmailChange: vi.fn(),
        onOpenCloseModal: vi.fn(),
      })
    );

    // Verify accessible labels
    expect(html).toContain('for="user-profile-name"');
    expect(html).toContain('id="user-profile-name"');
    expect(html).toContain('for="user-profile-email"');
    expect(html).toContain('id="user-profile-email"');
    expect(html).toContain('for="user-profile-phone"');
    expect(html).toContain('id="user-profile-phone"');
    expect(html).toContain('for="user-profile-address1"');
    expect(html).toContain('id="user-profile-address1"');
    expect(html).toContain('for="user-profile-pincode"');
    expect(html).toContain('id="user-profile-pincode"');

    // Verify populated values
    expect(html).toContain('value="Jane Doe"');
    expect(html).toContain('value="operator@studio.com"');
    expect(html).toContain('value="+919876543210"');
    expect(html).toContain('value="Shop #12, Market Road"');
    expect(html).toContain('value="560001"');

    // Danger zone & verified email change button
    expect(html).toContain('readOnly=""');
    expect(html).toContain('Change Login Email');
    expect(html).toContain('Danger Zone');
    expect(html).toContain('Close Account');
  });

  it('renders EmailChangeFlow steps and AdminPortalHeader Account Settings button', () => {
    const flowHtml = renderToStaticMarkup(
      React.createElement(EmailChangeFlow, {
        step: 'enter_new',
        maskedCurrentEmail: 'o***r@studio.com',
        newEmail: '',
        setNewEmail: vi.fn(),
        otpCode: '',
        setOtpCode: vi.fn(),
        cooldown: 0,
        submitting: false,
        error: null,
        warnings: [],
        onResendCurrent: vi.fn(),
        onVerifyCurrent: vi.fn(),
        onSubmitNewEmail: vi.fn(),
        onResendNew: vi.fn(),
        onConfirmNew: vi.fn(),
        onCancel: vi.fn(),
        onReAuthenticate: vi.fn(),
      })
    );
    expect(flowHtml).toContain('id="new-login-email"');
    expect(flowHtml).toContain('Send Verification Code');

    const adminHeaderHtml = renderToStaticMarkup(
      React.createElement(AdminPortalHeader, {
        email: 'admin@snapprint.in',
        activeTab: 'overview',
        onSelectTab: vi.fn(),
        onRefresh: vi.fn(),
        onOpenAccountSettings: vi.fn(),
        onLogout: vi.fn(),
      })
    );
    expect(adminHeaderHtml).toContain('Account Settings');
  });

  it('renders account closure modal with confirmation phrase instruction', () => {
    const html = renderToStaticMarkup(
      React.createElement(UserAccountCloseModal, {
        isOpen: true,
        closing: false,
        inShell: true,
        onClose: vi.fn(),
        onConfirm: vi.fn(),
      })
    );

    expect(html).toContain('Close Account Permanently');
    expect(html).toContain('CLOSE MY ACCOUNT');
    expect(html).toContain('id="confirm-phrase-input"');
    expect(html).toContain('id="closure-reason-input"');
  });
});
