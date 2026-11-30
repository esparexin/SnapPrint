import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { HomeLandingContent } from '../app/components/home-landing-content';
import HomePage from '../app/page';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

describe('Landing Page Modernization & Value Proposition', () => {
  it('renders modern hero section with clear printing value proposition', () => {
    const html = renderToStaticMarkup(
      React.createElement(HomeLandingContent, {
        topNav: [
          { label: 'About', href: '/about' },
          { label: 'Login', href: '/portal' },
        ],
        onOpenPrivacy: vi.fn(),
        onOpenTerms: vi.fn(),
      })
    );

    expect(html).toContain('SnapPrint');
    expect(html).toContain('Fast, Simple Printing for Local Xerox Shops');
    expect(html).not.toContain('The Zero-Friction Print Network for Physical Xerox Centers');
    expect(html).toContain('How SnapPrint Works at the Counter');
    expect(html).toContain('Engineered for Counter Speed &amp; Security');

    // Verify requested items are cleanly removed
    expect(html).not.toContain('Traditional Xerox vs. The SnapPrint Standard');
    expect(html).not.toContain('Traditional Xerox Counter');
    expect(html).not.toContain('Counter QR Session');
    expect(html).not.toContain('Project_Thesis_Final.pdf');
    expect(html).not.toContain('SnapPrint Desktop Agent');
    expect(html).not.toContain('Direct Hardware Spooling • Zero WhatsApp Leaks');
    expect(html).not.toContain('Canon iR2525');
    expect(html).not.toContain('120m Ephemeral Purge');
    expect(html).not.toContain('Direct Windows Spooler');
    expect(html).not.toContain('Instant Auto-Quotation');

    // Verify highlights
    expect(html).toContain('Zero WhatsApp Sharing');
    expect(html).toContain('No Queue, Only Spooler Queue');

    // Verify simple English wording
    expect(html).toContain('Scan Shop QR Code');
    expect(html).toContain('Upload and Choose Options');
    expect(html).toContain('Pay and Print');
    expect(html).toContain('Direct PC Printing');
    expect(html).toContain('Your Own Shop Prices');
    expect(html).toContain('Automatic File Deletion');
    expect(html).toContain('Smart Printer Routing');

    // Verify mobile horizontal carousel structure and clean progress indicator without dots/pills
    expect(html).toContain('home-carousel-track');
    expect(html).toContain('home-carousel-card');
    expect(html).toContain('home-carousel-progress');
    expect(html).not.toContain('●');

    expect(html).toContain('Privacy Policy');
    expect(html).toContain('Terms &amp; Conditions');
    expect(html).toContain('Refund Policy');
    expect(html).toContain('About Us');
  });

  it('renders clean HomePage shell under line budgets without pushpin canvas', () => {
    const html = renderToStaticMarkup(React.createElement(HomePage));
    expect(html).toContain('SnapPrint');
    expect(html).not.toContain('pushpin');
    expect(html).not.toContain('tpf-stage');
  });
});
