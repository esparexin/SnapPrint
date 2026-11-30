import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PublicHeader } from '../app/components/public-header';
import { PublicMobileNav } from '../app/components/public-mobile-nav';
import { PublicFooter } from '../app/components/public-footer';
import { AboutView } from '../app/about/components/about-view';

const render = untypedRenderToStaticMarkup as (el: React.ReactElement) => string;

describe('Public Website Navigation & Footer', () => {
  it('renders PublicHeader with brand, desktop nav, and mobile menu button', () => {
    const html = render(React.createElement(PublicHeader));
    expect(html).toContain('SnapPrint');
    expect(html).not.toContain('Cloud Xerox');
    expect(html).toContain('How It Works');
    expect(html).toContain('Why SnapPrint');
    expect(html).toContain('About Us');
    expect(html).toContain('Shop Login');
    expect(html).toContain('Register Shop (Free)');
    expect(html).toContain('aria-label="Open mobile menu"');
  });

  it('renders PublicHeader with session-aware links when authenticated', () => {
    const operatorAuth = {
      user: {
        id: 'u1',
        email: 'op@test.com',
        name: 'Op',
        status: 'active' as const,
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
      },
      memberships: [
        {
          userId: 'u1',
          studioId: 's1',
          role: 'studio_owner' as const,
          status: 'active' as const,
          createdAt: '2026-01-01',
        },
      ],
    };
    const html = render(React.createElement(PublicHeader, { auth: operatorAuth }));
    expect(html).toContain('Shop Portal');
    expect(html).toContain('Sign Out');
  });

  it('renders PublicMobileNav when open and hides when closed', () => {
    const closedHtml = render(
      React.createElement(PublicMobileNav, { isOpen: false, onClose: () => {} })
    );
    expect(closedHtml).toBe('');

    const openHtml = render(
      React.createElement(PublicMobileNav, { isOpen: true, onClose: () => {} })
    );
    expect(openHtml).toContain('aria-label="Navigation Menu"');
    expect(openHtml).toContain('aria-label="Close menu"');
    expect(openHtml).toContain('How It Works');
    expect(openHtml).toContain('About Us');
    expect(openHtml).toContain('Shop Portal Login');
    expect(openHtml).toContain('Register Shop (Free)');
  });

  it('renders PublicFooter with product, company, and legal links', () => {
    const html = render(React.createElement(PublicFooter));
    expect(html).toContain('SnapPrint');
    expect(html).toContain('How It Works');
    expect(html).toContain('Why SnapPrint');
    expect(html).toContain('About Us');
    expect(html).toContain('Privacy Policy');
    expect(html).toContain('Terms &amp; Conditions');
    expect(html).toContain('Refund Policy');
    expect(html).toContain('Zero WhatsApp leaks');
    expect(html).not.toContain('120m Ephemeral Document Purge');
    expect(html).toContain('Developed by');
    expect(html).toContain('https://www.palnadu.dev');
    expect(html).toContain('public-footer-grid');
    expect(html).toContain('public-footer-brand');
    expect(html).toContain('public-footer-col');
  });

  it('renders modern AboutView with story narrative and architectural pillars without carousels', () => {
    const html = render(React.createElement(AboutView));
    expect(html).toContain('Our Story &amp; Purpose');
    expect(html).not.toContain('●');
    expect(html).toContain('Modernizing Physical Xerox Counters Without WhatsApp Privacy Leaks');
    expect(html).toContain('Our Core Architectural Pillars');
    expect(html).toContain('mobile-2col-grid');
    expect(html).toContain('mobile-2col-card');
    expect(html).toContain('Ephemeral Privacy by Architecture');
    expect(html).toContain('Edge-to-Cloud Hardware Spooling');
    expect(html).toContain('Fair Economics for Local Operators');
    expect(html).toContain('Register Your Shop Now →');
    expect(html).not.toContain('steps-scroll');
    expect(html).not.toContain('why-scroll');
  });
});
