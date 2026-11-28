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
    expect(html).toContain('Digital Counter Xerox &amp; Cloud Printing');
    expect(html).toContain('Instant Local Printing Without Privacy Leaks');
    expect(html).toContain('Direct Phone Upload');
    expect(html).toContain('Transparent Rates');
    expect(html).toContain('Direct Desktop Spooler');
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
