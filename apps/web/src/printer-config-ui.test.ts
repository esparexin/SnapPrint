import React from 'react';
import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { Studio } from '@snapprint/contracts';
import { PrinterConfigEditor } from '../app/components/printer-config-editor.js';
import { PrinterPageSetupSection } from '../app/components/printer-page-setup-section.js';
import { PrinterPaperSizePicker } from '../app/components/printer-paper-size-picker.js';
import { ShopRateInputsGrid } from '../app/components/shop-rate-inputs-grid.js';
import { StudioDefaultRatesSection } from '../app/components/studio-default-rates-section.js';
import { StudioPrinter } from './printer-client.js';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

describe('Printer Configuration & Capability-Based UI Gating', () => {
  const dummyStudio: Studio = {
    id: 'std_test',
    slug: 'test-shop',
    name: 'Test Shop',
    status: 'active',
    settings: { currency: 'INR', autoApproveOrders: false },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  describe('ShopRateInputsGrid capability gating', () => {
    it('renders only B&W Single when color and duplex are unsupported', () => {
      const html = renderToStaticMarkup(
        React.createElement(ShopRateInputsGrid, {
          supportsBw: true,
          supportsColor: false,
          supportsDuplex: false,
          onUpdateBwRate: vi.fn(),
          onUpdateColorRate: vi.fn(),
        })
      );

      expect(html).toContain('B&amp;W Single (₹/page)');
      expect(html).not.toContain('B&amp;W Duplex');
      expect(html).not.toContain('Color Single');
      expect(html).not.toContain('Color Duplex');
    });

    it('renders B&W Single and Color Single when color is supported but duplex is not', () => {
      const html = renderToStaticMarkup(
        React.createElement(ShopRateInputsGrid, {
          supportsBw: true,
          supportsColor: true,
          supportsDuplex: false,
          onUpdateBwRate: vi.fn(),
          onUpdateColorRate: vi.fn(),
        })
      );

      expect(html).toContain('B&amp;W Single (₹/page)');
      expect(html).toContain('Color Single (₹/page)');
      expect(html).not.toContain('B&amp;W Duplex');
      expect(html).not.toContain('Color Duplex');
    });

    it('renders all 4 tiers when both color and duplex are supported', () => {
      const html = renderToStaticMarkup(
        React.createElement(ShopRateInputsGrid, {
          supportsBw: true,
          supportsColor: true,
          supportsDuplex: true,
          onUpdateBwRate: vi.fn(),
          onUpdateColorRate: vi.fn(),
        })
      );

      expect(html).toContain('B&amp;W Single (₹/page)');
      expect(html).toContain('B&amp;W Duplex (₹/sheet)');
      expect(html).toContain('Color Single (₹/page)');
      expect(html).toContain('Color Duplex (₹/sheet)');
    });
  });

  describe('PrinterPaperSizePicker', () => {
    it('marks enabled sizes with Active and disabled with Off', () => {
      const html = renderToStaticMarkup(
        React.createElement(PrinterPaperSizePicker, {
          selectedSizes: ['A4', 'A3'],
          onToggleSize: vi.fn(),
        })
      );

      expect(html).toContain('✓ A4 Document');
      expect(html).toContain('Active');
      expect(html).toContain('+ Legal Document');
      expect(html).toContain('Off');
    });
  });

  describe('PrinterPageSetupSection printer-wise configuration', () => {
    it('renders StudioDefaultRatesSection when 0 printers are enrolled', () => {
      const html = renderToStaticMarkup(
        React.createElement(PrinterPageSetupSection, {
          studioId: 'std_test',
          printers: [],
          studio: dummyStudio,
        })
      );

      expect(html).toContain('Studio Fallback Print Rates (No Connected Printers)');
      expect(html).toContain('No physical printers are currently paired');
    });

    it('renders printer tabs for independent configuration when printers are enrolled', () => {
      const printers: StudioPrinter[] = [
        {
          id: 'prn_1',
          studioId: 'std_test',
          name: 'HP LaserJet Pro',
          driverName: 'HP M126nw',
          role: 'active_bw',
          isColorSupported: false,
          supportedPaperSizes: ['A4'],
          duplexSupport: 'supported',
          status: 'online',
          lastSeenAt: new Date().toISOString(),
        },
        {
          id: 'prn_2',
          studioId: 'std_test',
          name: 'Canon Color LBP',
          driverName: 'Canon LBP623',
          role: 'active_color',
          isColorSupported: true,
          supportedPaperSizes: ['A4', 'A3'],
          duplexSupport: 'unsupported',
          status: 'online',
          lastSeenAt: new Date().toISOString(),
        },
      ];

      const html = renderToStaticMarkup(
        React.createElement(PrinterPageSetupSection, {
          studioId: 'std_test',
          printers,
          studio: dummyStudio,
        })
      );

      expect(html).toContain('Printer Configuration &amp; Pricing');
      expect(html).toContain('HP LaserJet Pro');
      expect(html).toContain('Canon Color LBP');
      // Selected printer (prn_1) is monochrome + duplex
      expect(html).toContain('Monochrome Only');
      expect(html).toContain('Duplex (Two-Sided)');
    });
  });
});
