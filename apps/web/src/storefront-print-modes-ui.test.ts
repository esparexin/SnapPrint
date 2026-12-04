import React from 'react';
import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { StudioPublicCapabilities } from '@snapprint/contracts';
import { DocumentOptionsGrid } from '../app/s/[slug]/document-options-grid.js';
import { reconcileOptionModes } from '../app/s/[slug]/document-options-helpers.js';
import { DocumentRateSelector } from '../app/s/[slug]/document-rate-selector.js';
import { createDefaultConfig } from '../app/s/[slug]/document-print-workflow-helpers.js';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

describe('Storefront Print Type Conditional Rendering', () => {
  it('displays only Black & White when configured as B&W Only', () => {
    const caps: StudioPublicCapabilities = {
      supportsBlackAndWhite: true,
      supportsColor: false,
      supportsDuplex: false,
      supportedDuplexSizes: [],
      supportedPaperSizes: ['A4'],
    };
    const html = renderToStaticMarkup(
      React.createElement(DocumentRateSelector, {
        colorMode: 'black_and_white',
        sides: 'single_sided',
        paperSize: 'A4',
        capabilities: caps,
        isSinglePage: false,
        onSelect: vi.fn(),
      })
    );
    expect(html).toContain('Black &amp; White');
    expect(html).not.toContain('Colour');
  });

  it('displays only Colour and defaults to color when configured as Colour Only', () => {
    const caps: StudioPublicCapabilities = {
      supportsBlackAndWhite: false,
      supportsColor: true,
      supportsDuplex: false,
      supportedDuplexSizes: [],
      supportedPaperSizes: ['A4'],
    };
    const def = createDefaultConfig('ast_1234567890abcdef', caps);
    expect(def.colorMode).toBe('color');

    const html = renderToStaticMarkup(
      React.createElement(DocumentRateSelector, {
        colorMode: 'color',
        sides: 'single_sided',
        paperSize: 'A4',
        capabilities: caps,
        isSinglePage: false,
        onSelect: vi.fn(),
      })
    );
    expect(html).toContain('Colour');
    expect(html).not.toContain('Black &amp; White');
  });

  it('displays both B&W and Colour when both are supported, and filters per paper size', () => {
    const caps: StudioPublicCapabilities = {
      supportsBlackAndWhite: true,
      supportsColor: true,
      supportsDuplex: false,
      supportedDuplexSizes: [],
      supportedPaperSizes: ['A4', 'A3'],
      paperSizeCapabilities: {
        A4: { supportsBw: true, supportsColor: false, supportsDuplex: false },
        A3: { supportsBw: false, supportsColor: true, supportsDuplex: false },
      },
    };

    const htmlA4 = renderToStaticMarkup(
      React.createElement(DocumentOptionsGrid, {
        config: {
          assetId: 'ast_1234567890abcdef',
          paperSize: 'A4',
          colorMode: 'black_and_white',
          sides: 'single_sided',
          orientation: 'portrait',
          scaling: 'fit_to_page',
          pageSelection: 'all',
          copies: 1,
        },
        capabilities: caps,
        onUpdate: vi.fn(),
      })
    );
    expect(htmlA4).toContain('Black &amp; White');
    expect(htmlA4).not.toContain('Colour');

    const htmlA3 = renderToStaticMarkup(
      React.createElement(DocumentOptionsGrid, {
        config: {
          assetId: 'ast_1234567890abcdef',
          paperSize: 'A3',
          colorMode: 'color',
          sides: 'single_sided',
          orientation: 'portrait',
          scaling: 'fit_to_page',
          pageSelection: 'all',
          copies: 1,
        },
        capabilities: caps,
        onUpdate: vi.fn(),
      })
    );
    expect(htmlA3).toContain('Colour');
    expect(htmlA3).not.toContain('Black &amp; White');
  });

  it('shows Back-to-Back only for modes with duplex support and resets sides on mismatch', () => {
    const caps: StudioPublicCapabilities = {
      supportsBlackAndWhite: true,
      supportsColor: true,
      supportsDuplex: true,
      supportedDuplexSizes: ['A4'],
      supportedPaperSizes: ['A4', '4x6'],
      paperSizeCapabilities: {
        A4: {
          supportsBw: true,
          supportsColor: true,
          supportsDuplex: true,
          supportsBwDuplex: true,
          supportsColorDuplex: false,
        },
        '4x6': {
          supportsBw: false,
          supportsColor: true,
          supportsDuplex: false,
          supportsBwDuplex: false,
          supportsColorDuplex: false,
        },
      },
    };

    const bwHtml = renderToStaticMarkup(
      React.createElement(DocumentRateSelector, {
        colorMode: 'black_and_white',
        sides: 'single_sided',
        paperSize: 'A4',
        capabilities: caps,
        isSinglePage: false,
        onSelect: vi.fn(),
      })
    );
    expect(bwHtml.match(/Back-to-Back/g)?.length).toBe(1);

    const reconciled = reconcileOptionModes(
      {
        assetId: 'ast_1234567890abcdef',
        paperSize: 'A4',
        colorMode: 'color',
        sides: 'double_sided',
        orientation: 'portrait',
        scaling: 'fit_to_page',
        pageSelection: 'all',
        copies: 1,
      },
      'A4',
      false,
      caps
    );
    expect(reconciled?.sides).toBe('single_sided');
  });
});
