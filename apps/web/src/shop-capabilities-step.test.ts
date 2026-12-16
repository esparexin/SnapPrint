import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ShopCapabilitiesStep } from '../app/components/shop-capabilities-step';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

describe('Operator custom auto-print page limit', () => {
  const render = (pageLimit: number) =>
    renderToStaticMarkup(
      React.createElement(ShopCapabilitiesStep, {
        studioId: 'studio_test',
        initialCapabilities: {
          autoPrintMaxPages: pageLimit,
          isAutoPrintEnabled: true,
          supportsColor: true,
          supportsBlackAndWhite: true,
          supportedPaperSizes: ['A4'],
        },
        onSuccess: vi.fn(),
        onBack: vi.fn(),
      })
    );

  it('shows a numeric input instead of fixed legacy options', () => {
    const html = render(40);
    expect(html).toContain('id="auto-print-threshold"');
    expect(html).toContain('inputMode="numeric"');
    expect(html).toContain('value="40"');
    expect(html).not.toContain('<select');
    expect(html).not.toContain('30 Pages (Recommended)');
  });

  it('displays previously saved custom values without snapping to old choices', () => {
    expect(render(37)).toContain('value="37"');
    expect(render(240)).toContain('value="240"');
  });
});
