import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ErrorPrinterIllustration } from '../app/components/error-illustrations';
import { ErrorPageView } from '../app/components/error-page-view';
import { PortalMembershipStatus } from '../app/components/portal-membership-status';
import AdminRouteError from '../app/admin/error';
import OperatorRouteError from '../app/operator/error';
import PortalRouteError from '../app/portal/error';
import StorefrontRouteError from '../app/s/[slug]/error';
import { CustomerStudioError, CustomerStudioInactive } from '../app/s/[slug]/customer-status-views';
import { CustomerApiError } from './customer-client';
import { GLOBAL_ERROR_FALLBACK_CSS } from './error-global-css';
import { type ErrorIllustrationKind, resolveErrorPresentation } from './error-presentation';

const renderHtml = untypedRenderToStaticMarkup as (el: React.ReactElement) => string;

describe('Error Taxonomy, Printer SVGs, Surface Integration & Responsive CSS', () => {
  it('classifies 4xx and 5xx scenarios accurately without leaking internal exceptions', () => {
    const cases: Array<
      [Parameters<typeof resolveErrorPresentation>[0], ErrorIllustrationKind, boolean]
    > = [
      [{ statusCode: 400, code: 'INVALID_STUDIO_SLUG', surface: 'storefront' }, 'paper-jam', false],
      [{ statusCode: 401, surface: 'operator' }, 'restricted-access', false],
      [{ statusCode: 403, surface: 'admin' }, 'restricted-access', false],
      [{ statusCode: 404, surface: 'storefront', slug: 'alpha' }, 'missing-paper', false],
      [{ statusCode: 410, code: 'DOCUMENT_DELETED' }, 'missing-paper', false],
      [{ statusCode: 413, surface: 'storefront' }, 'paper-jam', false],
      [{ statusCode: 429, surface: 'storefront' }, 'paper-jam', true],
      [{ statusCode: 0, code: 'NETWORK_ERROR', surface: 'operator' }, 'connection-failure', true],
      [{ statusCode: 503, surface: 'storefront' }, 'maintenance', true],
      [{ statusCode: 500, surface: 'public', isGlobalCrash: true }, 'maintenance', true],
    ];

    for (const [input, illustration, retryable] of cases) {
      const res = resolveErrorPresentation(input);
      expect(res.illustration).toBe(illustration);
      expect(res.retryable).toBe(retryable);
      expect(res.contextNote.length).toBeGreaterThan(20);
    }

    const leaked = resolveErrorPresentation({
      statusCode: 403,
      rawMessage: 'mongodb://user:pass@127.0.0.1:27017 ECONNREFUSED stack trace',
    });
    expect(leaked.description).not.toContain('mongodb://');
    expect(leaked.description).not.toContain('127.0.0.1');
    expect(leaked.description).not.toContain('ECONNREFUSED');
  });

  it('renders all 5 lightweight inline printer SVG illustrations without external assets', () => {
    const kinds: ErrorIllustrationKind[] = [
      'missing-paper',
      'paper-jam',
      'restricted-access',
      'connection-failure',
      'maintenance',
    ];
    for (const kind of kinds) {
      const html = renderHtml(React.createElement(ErrorPrinterIllustration, { kind }));
      expect(html).toContain('<svg');
      expect(html).toContain('aria-hidden="true"');
      expect(html).not.toContain('<img');
      expect(html).not.toContain('http');
    }
  });

  it('prevents duplicate retry invocations while busy or disabled in ErrorPageView', () => {
    const onClick = vi.fn();
    const busyEl = ErrorPageView({
      statusLabel: '503 • Service Unavailable',
      title: 'Service temporarily unavailable',
      description: 'Try again shortly.',
      illustration: 'maintenance',
      primaryAction: {
        kind: 'button',
        label: 'Retry Connection',
        busy: true,
        busyLabel: 'Reconnecting...',
        onClick,
      },
    });
    const walkAndClick = (node: unknown) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) return node.forEach(walkAndClick);
      const el = node as { type?: unknown; props?: Record<string, unknown> };
      if (el.type === 'button' && typeof el.props?.onClick === 'function') {
        (el.props.onClick as () => void)();
      }
      if (el.props?.children) walkAndClick(el.props.children);
    };
    walkAndClick(busyEl);
    expect(onClick).not.toHaveBeenCalled();

    const busyHtml = renderHtml(busyEl);
    expect(busyHtml).toContain('Reconnecting...');
    expect(busyHtml).toContain('aria-busy="true"');
    expect(busyHtml).toContain('disabled=""');
  });

  it('renders Storefront error scenarios with appropriate retry vs non-retry actions and preserves hardware clarity', () => {
    const err404 = renderHtml(
      React.createElement(CustomerStudioError, {
        slug: 'missing-shop',
        error: new CustomerApiError('Not found', 404, 'STUDIO_NOT_FOUND'),
        onRetry: vi.fn(),
      })
    );
    expect(err404).toContain('Studio Not Found');
    expect(err404).not.toContain('Retry Connection');
    expect(err404).toMatch(/not a physical printer|no printer hardware was contacted/);

    const err400 = renderHtml(
      React.createElement(CustomerStudioError, {
        slug: 'bad!slug',
        error: new CustomerApiError('Invalid slug', 400, 'INVALID_STUDIO_SLUG'),
        onRetry: vi.fn(),
      })
    );
    expect(err400).toContain('400 • Invalid Shop Link');
    expect(err400).not.toContain('Retry Connection');

    const err503 = renderHtml(
      React.createElement(CustomerStudioError, {
        slug: 'busy-shop',
        error: new CustomerApiError('Unavailable', 503, 'SERVICE_UNAVAILABLE'),
        onRetry: vi.fn(),
        retrying: true,
      })
    );
    expect(err503).toContain('503 • Service Unavailable');
    expect(err503).toContain('Reconnecting...');
    expect(err503).toContain('uploaded files, print settings, or placed orders');

    const inactiveHtml = renderHtml(
      React.createElement(CustomerStudioInactive, {
        studio: {
          id: 'std_1',
          slug: 'demo',
          name: 'Demo Print',
          status: 'suspended',
          currency: 'INR',
          contactPhone: '+919876543210',
          capabilities: {
            supportedPaperSizes: ['A4'],
            supportsColor: false,
            supportsDuplex: false,
            supportedDuplexSizes: [],
            customPaperSizes: [],
          },
          payment: {
            enableCounterPayment: true,
            enableOnlinePayment: false,
            isRazorpayConfirmed: false,
          },
        },
      })
    );
    expect(inactiveHtml).toContain('Shop Offline');
    expect(inactiveHtml).toContain('href="tel:+919876543210"');
    expect(inactiveHtml).not.toContain('suspended');
  });

  it('renders route-segment error boundaries across storefront, portal, operator, and admin surfaces', () => {
    const reset = vi.fn();
    const err = Object.assign(new Error('Internal detail'), { digest: 'SEG_123' });
    const sf = renderHtml(React.createElement(StorefrontRouteError, { error: err, reset }));
    const pt = renderHtml(React.createElement(PortalRouteError, { error: err, reset }));
    const op = renderHtml(React.createElement(OperatorRouteError, { error: err, reset }));
    const ad = renderHtml(React.createElement(AdminRouteError, { error: err, reset }));
    const mb = renderHtml(
      React.createElement(PortalMembershipStatus, {
        uiState: 'no_memberships',
        selectedStudioId: null,
        onResetStudio: vi.fn(),
        onOpenWizard: vi.fn(),
      })
    );

    for (const html of [sf, pt, op, ad]) {
      expect(html).toContain('SEG_123');
      expect(html).toContain('Try Again');
      expect(html).not.toContain('Internal detail');
      expect(html).toMatch(/not a (?:physical )?printer(?: hardware)? fault/);
    }
    expect(sf).toContain('uploaded files, print settings, or placed orders');
    expect(pt).toContain('Active shop orders, payments, and paired printer queues');
    expect(ad).toContain('Tenant configurations, orders, and billing records');
    expect(mb).toContain('No Active Studio Memberships');
    expect(mb).toContain('Set Up Your Shop');
  });

  it('defines centralized responsive, reduced-motion, and forced-colors error CSS rules', () => {
    const css = fs.readFileSync(path.resolve(__dirname, '../app/globals.css'), 'utf8');
    expect(css).toContain('.sp-error-page');
    expect(css).toContain('.sp-error-card');
    expect(css).toContain('.sp-error-btn');
    expect(css).toContain('@media (max-width: 480px)');
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    expect(css).toContain('@media (forced-colors: active)');
    expect(GLOBAL_ERROR_FALLBACK_CSS).toContain('.sp-error-page');
    expect(GLOBAL_ERROR_FALLBACK_CSS).toContain('@media(max-width:480px)');
    expect(GLOBAL_ERROR_FALLBACK_CSS).toContain('@media(forced-colors:active)');
  });
});
