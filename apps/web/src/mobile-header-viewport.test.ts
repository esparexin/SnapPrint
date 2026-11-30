import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { adminLayoutStyles } from '../app/admin/admin-layout-styles';
import { OperatorStudioHub } from '../app/components/operator-studio-hub';
import { publicNavStyles } from '../app/components/public-nav-styles';
import { HowItWorksView } from '../app/how-it-works/components/how-it-works-view';
import { WhyView } from '../app/why/components/why-view';

const render = untypedRenderToStaticMarkup as (el: React.ReactElement) => string;

describe('Mobile Header Viewport & Anchor Safety Audit', () => {
  it('enforces safe-area-inset on sticky header styles across public and admin hubs', () => {
    expect(publicNavStyles.header).toBeDefined();
    expect(publicNavStyles.header.position).toBe('sticky');
    expect(publicNavStyles.header.paddingTop).toBe('env(safe-area-inset-top, 0px)');

    expect(publicNavStyles.drawerPane).toBeDefined();
    expect(publicNavStyles.drawerPane.paddingTop).toContain('env(safe-area-inset-top, 0px)');

    expect(adminLayoutStyles.header).toBeDefined();
    expect(adminLayoutStyles.header.position).toBe('sticky');
    expect(adminLayoutStyles.header.paddingTop).toBe('env(safe-area-inset-top, 0px)');
  });

  it('renders section IDs on dedicated views so anchored navigation targets exist cleanly', () => {
    const whyHtml = render(React.createElement(WhyView));
    expect(whyHtml).toContain('id="comparison"');
    expect(whyHtml).toContain('id="benefits"');
    expect(whyHtml).toContain('class="public-main-content"');

    const howHtml = render(React.createElement(HowItWorksView));
    expect(howHtml).toContain('id="customer-flow"');
    expect(howHtml).toContain('id="operator-flow"');
    expect(howHtml).toContain('class="public-main-content"');
  });

  it('renders OperatorStudioHub with menu nav container and accessible tabs', () => {
    const onNavigate = vi.fn();
    const html = render(
      React.createElement(OperatorStudioHub, {
        activeView: 'printer_setup',
        onNavigate,
      })
    );

    expect(html).toContain('class="portal-menu-nav"');
    expect(html).toContain('class="portal-tablist"');
    expect(html).toContain('id="portal-tab-printer_setup"');
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain('id="portal-tab-orders"');
    expect(html).toContain('aria-selected="false"');
  });

  it('verifies globals.css includes scroll-padding-top and scroll-margin-top for mobile header clearance', () => {
    const cssPath = path.resolve(__dirname, '../app/globals.css');
    const css = fs.readFileSync(cssPath, 'utf-8');

    // Root html scroll-padding-top
    expect(css).toContain('scroll-padding-top: calc(72px + env(safe-area-inset-top, 0px));');
    expect(css).toContain('scroll-padding-top: calc(88px + env(safe-area-inset-top, 0px));');

    // Anchors, sections and tab panel cards scroll-margin-top
    expect(css).toContain('scroll-margin-top: calc(72px + env(safe-area-inset-top, 0px));');
    expect(css).toContain('scroll-margin-top: calc(88px + env(safe-area-inset-top, 0px));');
    expect(css).toContain('.portal-section-card');
    expect(css).toContain('.portal-tab');
    expect(css).toContain('.public-main-content');
  });
});
