import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { validatePrintsAllowedInput } from '../app/components/prints-allowed-field';
import { ShopProfileSection } from '../app/components/shop-profile-section';
import { OrderPrintLimitNotice } from '../app/s/[slug]/order-print-limit-notice';
import { OrderSummaryCard } from '../app/s/[slug]/order-summary-card';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

describe('Prints Allowed UI & Storefront Over-Limit Notice (Issue #205)', () => {
  it('validates custom Prints Allowed values strictly within 1 to 500 when enabled', () => {
    expect(validatePrintsAllowedInput(false, '')).toEqual({ valid: true });
    expect(validatePrintsAllowedInput(true, '1')).toEqual({ valid: true, limit: 1 });
    expect(validatePrintsAllowedInput(true, '240')).toEqual({ valid: true, limit: 240 });
    expect(validatePrintsAllowedInput(true, '500')).toEqual({ valid: true, limit: 500 });
    expect(validatePrintsAllowedInput(true, '0').valid).toBe(false);
    expect(validatePrintsAllowedInput(true, '501').valid).toBe(false);
    expect(validatePrintsAllowedInput(true, '12.5').valid).toBe(false);
    expect(validatePrintsAllowedInput(true, '').valid).toBe(false);
  });

  it('renders editable Prints Allowed controls in ShopProfileSection reflecting saved and legacy states', () => {
    const baseStudio = {
      id: 'std_1',
      slug: 'std-1',
      name: 'Studio One',
      status: 'active' as const,
      settings: { currency: 'INR', autoApproveOrders: false },
      createdAt: '2026-12-08T00:00:00.000Z',
      updatedAt: '2026-12-08T00:00:00.000Z',
    };

    const withLimitHtml = renderToStaticMarkup(
      React.createElement(ShopProfileSection, {
        studioId: 'std_1',
        studio: {
          ...baseStudio,
          capabilities: { autoPrintMaxPages: 75, isAutoPrintEnabled: true },
        },
        onClose: vi.fn(),
        onUpdated: vi.fn(),
        inShell: true,
      })
    );
    expect(withLimitHtml).toContain('id="shop-prints-allowed-input"');
    expect(withLimitHtml).toContain('value="75"');

    const legacyHtml = renderToStaticMarkup(
      React.createElement(ShopProfileSection, {
        studioId: 'std_1',
        studio: baseStudio,
        onClose: vi.fn(),
        onUpdated: vi.fn(),
        inShell: true,
      })
    );
    expect(legacyHtml).toContain('id="shop-prints-allowed-input-toggle"');
    expect(legacyHtml).toContain('No limit active');
    expect(legacyHtml).not.toContain('id="shop-prints-allowed-input"');
  });

  it('renders OrderPrintLimitNotice with owner phone when present and safe fallback when missing', () => {
    const withPhone = renderToStaticMarkup(
      React.createElement(OrderPrintLimitNotice, {
        limit: 40,
        contactPhone: '9876543210',
        onContinue: vi.fn(),
      })
    );
    expect(withPhone).toContain('This store allows up to 40 sheets per order.');
    expect(withPhone).toContain('9876543210');
    expect(withPhone).toContain('>Continue<');

    const withoutPhone = renderToStaticMarkup(
      React.createElement(OrderPrintLimitNotice, {
        limit: 40,
        onContinue: vi.fn(),
      })
    );
    expect(withoutPhone).toContain('This store allows up to 40 sheets per order.');
    expect(withoutPhone).toContain('please contact the store owner.');
    expect(withoutPhone).not.toContain(' at .');
  });

  it('OrderSummaryCard shows over-limit notice and disables checkout when exceeding limit, and allows boundary or unlimited', () => {
    const makeCfg = (assetId: string, copies: number) => ({
      assetId,
      paperSize: 'A4' as const,
      colorMode: 'black_and_white' as const,
      sides: 'single_sided' as const,
      orientation: 'portrait' as const,
      scaling: 'fit_to_page' as const,
      pageSelection: 'all',
      copies,
    });

    const overHtml = renderToStaticMarkup(
      React.createElement(OrderSummaryCard, {
        slug: 'shop-1',
        sessionId: 'sess_1',
        token: 'tok_1',
        configs: [makeCfg('asset_1111111111111111', 2), makeCfg('asset_2222222222222222', 1)],
        pageCounts: { asset_1111111111111111: 12, asset_2222222222222222: 8 }, // 24 + 8 = 32 sheets
        capabilities: {
          supportsDuplex: false,
          supportedDuplexSizes: [],
          supportsColor: true,
          supportedPaperSizes: ['A4'],
          autoPrintMaxPages: 30,
          isAutoPrintEnabled: true,
        },
        contactPhone: '9123456789',
        onOrderSubmitted: vi.fn(),
      })
    );
    expect(overHtml).toContain('This store allows up to 30 sheets per order.');
    expect(overHtml).toContain('9123456789');
    expect(overHtml).toContain('Reduce order to 30 sheets or fewer to submit.');

    const atBoundaryHtml = renderToStaticMarkup(
      React.createElement(OrderSummaryCard, {
        slug: 'shop-1',
        sessionId: 'sess_1',
        token: 'tok_1',
        configs: [makeCfg('asset_1111111111111111', 3)],
        pageCounts: { asset_1111111111111111: 10 }, // 30 sheets
        capabilities: {
          supportsDuplex: false,
          supportedDuplexSizes: [],
          supportsColor: true,
          supportedPaperSizes: ['A4'],
          autoPrintMaxPages: 30,
          isAutoPrintEnabled: true,
        },
        onOrderSubmitted: vi.fn(),
      })
    );
    expect(atBoundaryHtml).not.toContain('This store allows up to');

    const legacyUnlimitedHtml = renderToStaticMarkup(
      React.createElement(OrderSummaryCard, {
        slug: 'shop-1',
        sessionId: 'sess_1',
        token: 'tok_1',
        configs: [makeCfg('asset_1111111111111111', 10)],
        pageCounts: { asset_1111111111111111: 20 }, // 200 sheets
        onOrderSubmitted: vi.fn(),
      })
    );
    expect(legacyUnlimitedHtml).not.toContain('This store allows up to');
  });
});
