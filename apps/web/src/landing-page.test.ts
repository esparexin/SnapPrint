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

    expect(html).toContain('Print orders made easy with your shop QR.');
    expect(html).toContain('href="/portal?action=register"');
    expect(html).toContain('href="#workflow"');
    expect(html).toContain('Windows PC and compatible printer required for printing');

    expect(html).toContain('aria-label="Play printer animation"');
    expect(html).toContain('data-stage="ready"');
    expect(html).toContain('home-printer-paper');
    expect(html).not.toContain('Play demo');

    expect(html).toContain('How it works at your counter');
    expect(html).toContain('home-workflow-track');
    expect(html).toContain('Put your QR on the counter');
    expect(html).toContain('Let customers choose');
    expect(html).toContain('Manage orders at the shop');

    expect(html).toContain('Run orders from the shop counter');
    expect(html).toContain('Set up your shop QR');
    expect(html).not.toContain('Automatic File Deletion');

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
