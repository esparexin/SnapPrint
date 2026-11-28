import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ShopProfileFields } from '../app/components/shop-profile-fields';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

describe('ShopProfileFields Accessibility & Labels', () => {
  it('binds labels to inputs via matching htmlFor and id attributes', () => {
    const html = renderToStaticMarkup(
      React.createElement(ShopProfileFields, {
        isAcceptingOrders: true,
        setIsAcceptingOrders: vi.fn(),
        tagline: 'Fast Prints',
        setTagline: vi.fn(),
        contactPhone: '9876543210',
        setContactPhone: vi.fn(),
        address: '123 Main St',
        setAddress: vi.fn(),
      })
    );

    expect(html).toContain('for="shop-tagline-input"');
    expect(html).toContain('id="shop-tagline-input"');

    expect(html).toContain('for="shop-contact-phone-input"');
    expect(html).toContain('id="shop-contact-phone-input"');

    expect(html).toContain('for="shop-address-input"');
    expect(html).toContain('id="shop-address-input"');
  });

  it('renders clean operational status without casual emojis', () => {
    const html = renderToStaticMarkup(
      React.createElement(ShopProfileFields, {
        isAcceptingOrders: false,
        setIsAcceptingOrders: vi.fn(),
        tagline: '',
        setTagline: vi.fn(),
        contactPhone: '',
        setContactPhone: vi.fn(),
        address: '',
        setAddress: vi.fn(),
      })
    );

    expect(html).toContain('Paused: Orders Closed');
    expect(html).toContain('Resume Orders');
    expect(html).not.toContain('⏸');
  });
});
