import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ShopActivationStep } from '../app/components/shop-activation-step';
import { ShopDetailsFormFields } from '../app/components/shop-details-form-fields';
import { PrintsAllowedField } from '../app/components/prints-allowed-field';
import { ShopProfileFields } from '../app/components/shop-profile-fields';
import { ShopRazorpayForm } from '../app/components/shop-razorpay-form';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

describe('ShopProfileFields Accessibility & Labels', () => {
  it('binds labels to inputs via matching htmlFor and id attributes and omits unused tagline', () => {
    const html = renderToStaticMarkup(
      React.createElement(ShopProfileFields, {
        studioName: 'Vikram Prints',
        contactPhone: '9876543210',
        setContactPhone: vi.fn(),
        address: '123 Main St',
        setAddress: vi.fn(),
      })
    );

    expect(html).not.toContain('shop-tagline-input');

    expect(html).toContain('for="shop-name-readonly"');
    expect(html).toContain('id="shop-name-readonly"');
    expect(html).toContain('value="Vikram Prints"');
    expect(html).toContain('readOnly=""');

    expect(html).toContain('for="shop-contact-phone-input"');
    expect(html).toContain('id="shop-contact-phone-input"');

    expect(html).toContain('for="shop-address-input"');
    expect(html).toContain('id="shop-address-input"');
    expect(html).toContain('maxLength="140"');
    expect(html).toContain('11/140 characters');
  });

  it('omits Accepting Customer Orders status card and Pause Orders button', () => {
    const html = renderToStaticMarkup(
      React.createElement(ShopProfileFields, {
        contactPhone: '',
        setContactPhone: vi.fn(),
        address: '',
        setAddress: vi.fn(),
      })
    );

    expect(html).not.toContain('Accepting Customer Orders');
    expect(html).not.toContain('Shop is active for uploads');
    expect(html).not.toContain('Pause Orders');
    expect(html).not.toContain('Resume Orders');
  });

  it('renders optional status badge and "Verify & Save" without old Save button', () => {
    const html = renderToStaticMarkup(
      React.createElement(ShopRazorpayForm, {
        studioId: 'std_1',
        isConfirmed: false,
        keyId: '',
        onKeyIdChange: vi.fn(),
        onVerificationSuccess: vi.fn(),
        onError: vi.fn(),
      })
    );
    expect(html).toContain('Optional — Not Configured');
    expect(html).toContain('Verify &amp; Save');
    expect(html).not.toContain('Verify Gateway Handshake');
    expect(html).not.toContain('Save Payment Settings');
    expect(html).not.toContain('Unconfirmed (Cash-Only Mode)');
  });

  it('avoids premature <10 digit phone errors during active entry and renders inline errors cleanly', () => {
    const typingHtml = renderToStaticMarkup(
      React.createElement(ShopDetailsFormFields, {
        name: 'Quick Print',
        slug: 'quick-print',
        city: 'Hyderabad',
        phone: '9876',
        tagline: '',
        slugSanity: { valid: true },
        onNameChange: vi.fn(),
        onCityChange: vi.fn(),
        onPhoneChange: vi.fn(),
        onTaglineChange: vi.fn(),
      })
    );
    expect(typingHtml).not.toContain('4/10');
    expect(typingHtml).not.toContain('sp-field-error');

    const limitErrHtml = renderToStaticMarkup(
      React.createElement(PrintsAllowedField, {
        enabled: true,
        value: '0',
        error: 'Enter a valid whole-number print limit between 1 and 500.',
        onToggleEnabled: vi.fn(),
        onValueChange: vi.fn(),
      })
    );
    expect(limitErrHtml).toContain('id="auto-print-threshold-error"');
    expect(limitErrHtml).toContain('aria-invalid="true"');

    const activationHtml = renderToStaticMarkup(
      React.createElement(ShopActivationStep, {
        studio: {
          id: 'std_1',
          slug: 'quick-print',
          name: 'Quick Print',
          status: 'onboarding',
          location: { city: 'Hyderabad' },
          settings: { currency: 'INR', autoApproveOrders: false },
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        onActivated: vi.fn(),
        onBack: vi.fn(),
      })
    );
    expect(activationHtml).toContain('Activate Shop &amp; Go Live');
    expect(activationHtml).not.toContain('🚀');
  });
});
