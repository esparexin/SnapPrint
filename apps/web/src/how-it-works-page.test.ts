import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HowItWorksView } from '../app/how-it-works/components/how-it-works-view';
import HowItWorksPage from '../app/how-it-works/page';
import { PublicHeader } from '../app/components/public-header';
import { PublicFooter } from '../app/components/public-footer';
import { PublicMobileNav } from '../app/components/public-mobile-nav';

const render = untypedRenderToStaticMarkup as (el: React.ReactElement) => string;

describe('How It Works Dedicated Page & Navigation', () => {
  it('renders HowItWorksView with customer flow, operator flow, and zero dots/symbols/pills', () => {
    const html = render(React.createElement(HowItWorksView));

    // Page headers & section title
    expect(html).toContain('How SnapPrint Works');
    expect(html).toContain('Simple, Private Printing at the Shop Counter');

    // Customer flow
    expect(html).toContain('For Customers at the Counter');
    expect(html).toContain('Scan Counter QR Code');
    expect(html).toContain('Upload and Pick Print Options');
    expect(html).toContain('Pay and Collect Prints');

    // Operator flow
    expect(html).toContain('For Shop Owners &amp; Operators');
    expect(html).toContain('Quick PC Setup');
    expect(html).toContain('Set Your Shop Rates');
    expect(html).toContain('Direct Spooling &amp; Clear Accounting');

    // Zero dots, pills, or unwanted symbols
    expect(html).not.toContain('●');
    expect(html).not.toContain('✓');
    expect(html).not.toContain('✕');

    // CTA
    expect(html).toContain('Ready to Modernize Your Counter?');
    expect(html).toContain('Register Your Shop (Free)');
    expect(html).toContain('Why SnapPrint');
  });

  it('renders HowItWorksPage shell cleanly under line budgets', () => {
    const html = render(React.createElement(HowItWorksPage));
    expect(html).toContain('How SnapPrint Works');
    expect(html).toContain('Simple, Private Printing at the Shop Counter');
  });

  it('links How It Works in header, footer, and mobile nav to dedicated /how-it-works page', () => {
    const headerHtml = render(React.createElement(PublicHeader));
    expect(headerHtml).toContain('href="/how-it-works"');
    expect(headerHtml).not.toContain('href="/#workflow"');

    const footerHtml = render(React.createElement(PublicFooter));
    expect(footerHtml).toContain('href="/how-it-works"');
    expect(footerHtml).not.toContain('href="/#workflow"');

    const navHtml = render(
      React.createElement(PublicMobileNav, { isOpen: true, onClose: () => {} })
    );
    expect(navHtml).toContain('href="/how-it-works"');
    expect(navHtml).not.toContain('href="/#workflow"');
  });
});
