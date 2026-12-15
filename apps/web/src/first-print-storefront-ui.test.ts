import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { PricingTierBreakdown } from '@snapprint/contracts';
import { DocumentRateSelector } from '../app/s/[slug]/document-rate-selector.js';
import { OrderPrintDetailsSection } from '../app/s/[slug]/order-print-details-section.js';
import { PricingTierBreakdownList } from '../app/s/[slug]/pricing-tier-breakdown-list.js';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

describe('Storefront: First Print Rate Display & Pricing Breakdown UI', () => {
  it('preserves regular rate display when first print is unconfigured or equal to regular', () => {
    const html = renderToStaticMarkup(
      React.createElement(DocumentRateSelector, {
        colorMode: 'black_and_white',
        sides: 'single_sided',
        paperSize: 'A4',
        printRates: {
          A4: {
            black_and_white: {
              singleSidedMinor: 200,
              doubleSidedMinor: 400,
              firstPrintSingleSidedMinor: 200,
            },
          },
        },
        capabilities: {
          supportedPaperSizes: ['A4'],
          supportsColor: false,
          supportsBlackAndWhite: true,
          supportsDuplex: true,
          supportedDuplexSizes: ['A4'],
        },
        isSinglePage: false,
        onSelect: vi.fn(),
      })
    );
    expect(html).toContain('₹2');
    expect(html).toContain('/page');
    expect(html).toContain('₹4');
    expect(html).toContain('/sheet');
    expect(html).not.toContain('First print:');
    expect(html).not.toContain('First print rate applies once');
  });

  it('displays First print and Each additional print labels when configured', () => {
    const html = renderToStaticMarkup(
      React.createElement(DocumentRateSelector, {
        colorMode: 'black_and_white',
        sides: 'single_sided',
        paperSize: 'A4',
        printRates: {
          A4: {
            black_and_white: {
              singleSidedMinor: 200,
              doubleSidedMinor: 400,
              firstPrintSingleSidedMinor: 500,
              firstPrintDoubleSidedMinor: 800,
            },
          },
        },
        capabilities: {
          supportedPaperSizes: ['A4'],
          supportsColor: false,
          supportsBlackAndWhite: true,
          supportsDuplex: true,
          supportedDuplexSizes: ['A4'],
        },
        isSinglePage: false,
        onSelect: vi.fn(),
      })
    );
    expect(html).toContain('First print:');
    expect(html).toContain('₹5');
    expect(html).toContain('Each additional print:');
    expect(html).toContain('₹2');
    expect(html).toContain('₹8');
    expect(html).toContain('₹4');
    expect(html).toContain(
      'First print pricing applies once for each applicable print rate in your order.'
    );
  });

  it('renders single-tier and multi-tier backend breakdowns cleanly without exposing internal IDs', () => {
    const singleTier: PricingTierBreakdown[] = [
      {
        paperSize: 'A4',
        colorMode: 'black_and_white',
        sides: 'single_sided',
        totalUnits: 5,
        firstPrintUnitMinor: 500,
        regularUnitMinor: 200,
        additionalUnits: 4,
        additionalSubtotalMinor: 800,
        tierSubtotalMinor: 1300,
        hasFirstPrintPricing: true,
      },
    ];
    const singleHtml = renderToStaticMarkup(
      React.createElement(PricingTierBreakdownList, { pricingBreakdown: singleTier })
    );
    expect(singleHtml).toContain('Total prints: 5');
    expect(singleHtml).toContain('First print');
    expect(singleHtml).toContain('₹5');
    expect(singleHtml).toContain('Additional prints (4 × ₹2)');
    expect(singleHtml).toContain('₹8');

    const multiTier: PricingTierBreakdown[] = [
      {
        paperSize: 'A4',
        colorMode: 'black_and_white',
        sides: 'single_sided',
        totalUnits: 3,
        firstPrintUnitMinor: 500,
        regularUnitMinor: 200,
        additionalUnits: 2,
        additionalSubtotalMinor: 400,
        tierSubtotalMinor: 900,
        hasFirstPrintPricing: true,
      },
      {
        paperSize: 'A4',
        colorMode: 'black_and_white',
        sides: 'single_sided',
        totalUnits: 2,
        firstPrintUnitMinor: 300,
        regularUnitMinor: 300,
        additionalUnits: 2,
        additionalSubtotalMinor: 600,
        tierSubtotalMinor: 600,
        hasFirstPrintPricing: false,
      },
    ];
    const multiHtml = renderToStaticMarkup(
      React.createElement(OrderPrintDetailsSection, {
        items: [
          {
            assetId: 'asset_1234567890abcdef',
            filename: 'notes.pdf',
            paperSize: 'A4',
            colorMode: 'black_and_white',
            sides: 'single_sided',
            orientation: 'portrait',
            scaling: 'fit_to_page',
            pageSelection: 'all',
            copies: 1,
            documentPageCount: 5,
            selectedPagesCount: 5,
            sheetsCount: 5,
            unitPriceMinor: 200,
            subtotalMinor: 1500,
          },
        ],
        totalAmountMinor: 1500,
        pricingBreakdown: multiTier,
      })
    );
    expect(multiHtml).toContain('A4 · B&amp;W · Single-sided (3 prints)');
    expect(multiHtml).toContain('A4 · B&amp;W · Single-sided (2 prints)');
    expect(multiHtml).toContain('Regular prints (2 × ₹3)');
    expect(multiHtml).toContain('₹15.00');
    expect(multiHtml).not.toContain('prn_');
  });
});
