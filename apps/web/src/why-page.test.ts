import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WhyView } from '../app/why/components/why-view';
import WhyPage from '../app/why/page';
import { PublicHeader } from '../app/components/public-header';
import { PublicFooter } from '../app/components/public-footer';
import { PublicMobileNav } from '../app/components/public-mobile-nav';

const render = untypedRenderToStaticMarkup as (el: React.ReactElement) => string;

describe('Why SnapPrint Dedicated Page & Navigation', () => {
  it('renders WhyView with full comparison matrix, benefits, and zero dots/symbols/pills', () => {
    const html = render(React.createElement(WhyView));

    // Page headers & section title
    expect(html).toContain('Why SnapPrint');
    expect(html).toContain('Traditional Xerox vs. The SnapPrint Standard');
    expect(html).toContain('Traditional Xerox Counter');
    expect(html).toContain('SnapPrint Modern Standard');

    // Comparison topics
    expect(html).toContain('Phone Numbers &amp; WhatsApp');
    expect(html).toContain('Pen Drives &amp; Malware');
    expect(html).toContain('Page Counting &amp; Rates');
    expect(html).toContain('Customer Privacy &amp; Crowds');
    expect(html).toContain('Payment &amp; Collection');

    // Benefits
    expect(html).toContain('Zero WhatsApp Friction');
    expect(html).toContain('Safe from Pen Drive Viruses');
    expect(html).toContain('Accurate and Instant Billing');

    // Zero dots or unwanted symbols
    expect(html).not.toContain('●');
    expect(html).not.toContain('✓');
    expect(html).not.toContain('✕');

    // CTA
    expect(html).toContain('Register Your Shop (Free)');
    expect(html).toContain('Shop Portal Login');
  });

  it('renders WhyPage shell cleanly under line budgets', () => {
    const html = render(React.createElement(WhyPage));
    expect(html).toContain('Why SnapPrint');
    expect(html).toContain('Traditional Xerox vs. The SnapPrint Standard');
  });

  it('links Why SnapPrint in header, footer, and mobile nav to dedicated /why page', () => {
    const headerHtml = render(React.createElement(PublicHeader));
    expect(headerHtml).toContain('href="/why"');
    expect(headerHtml).not.toContain('href="/#features">Why SnapPrint');
    expect(headerHtml).not.toContain('href="/#comparison">Why SnapPrint');

    const footerHtml = render(React.createElement(PublicFooter));
    expect(footerHtml).toContain('href="/why"');

    const navHtml = render(
      React.createElement(PublicMobileNav, { isOpen: true, onClose: () => {} })
    );
    expect(navHtml).toContain('href="/why"');
  });
});
