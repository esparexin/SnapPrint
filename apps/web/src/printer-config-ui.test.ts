import React from 'react';
import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { CustomPaperSize, Studio } from '@snapprint/contracts';
import { PrinterFleetTabContent } from '../app/components/printer-fleet-tab-content.js';
import { PrinterPageSetupSection } from '../app/components/printer-page-setup-section.js';
import { PrinterPaperSizePicker } from '../app/components/printer-paper-size-picker.js';
import { PrinterRowItem } from '../app/components/printer-row-item.js';
import { ShopPricingPreviewCard } from '../app/components/shop-pricing-preview-card.js';
import { ShopRateInputsGrid } from '../app/components/shop-rate-inputs-grid.js';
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
    it('renders compact labels, dimensions, + / × toggles, + Custom Size, and no Save button above rates', () => {
      const customSizes: CustomPaperSize[] = [
        {
          id: 'cps_poster_1',
          studioId: 'std_test',
          printerId: 'prn_1',
          name: '12x18 Poster',
          width: 12,
          height: 18,
          unit: 'in',
          isEnabled: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ];
      const html = renderToStaticMarkup(
        React.createElement(PrinterPaperSizePicker, {
          selectedSizes: ['A4', 'A3', 'cps_poster_1'],
          activeSize: 'A4',
          customSizes,
          onSelectSize: vi.fn(),
          onToggleSize: vi.fn(),
          onSaveCustomSize: vi.fn(),
          onDeleteCustomSize: vi.fn(),
        })
      );

      expect(html).toContain('Supported Paper Sizes for This Printer');
      expect(html).toContain('A4');
      expect(html).toContain('210 × 297 mm');
      expect(html).toContain('12x18 Poster');
      expect(html).toContain('12 × 18 in');
      expect(html).toContain('+ Custom Size');
      expect(html).toContain('Edit rates for A4');
      expect(html).toContain('aria-label="Remove A4 (210 × 297 mm)"');
      expect(html).toContain('Edit');
      expect(html).toContain('Remove');
      expect(html).toContain('×');
      expect(html).toContain('+');
      expect(html).not.toContain('>Save<');
      expect(html).not.toContain('Active');
      expect(html).not.toContain('>Off<');
    });
  });

  describe('ShopPricingPreviewCard subtle text', () => {
    it('renders compact Customer Quote Preview (A4) text without card clutter', () => {
      const html = renderToStaticMarkup(
        React.createElement(ShopPricingPreviewCard, { paperSize: 'A4' })
      );
      expect(html).toContain('Customer Quote Preview (A4)');
      expect(html).not.toContain('Billing Semantics');
      expect(html).not.toContain('Rates Incomplete');
    });
  });

  describe('PrinterRowItem status, chevron, and hostname resolution', () => {
    const basePrinter: StudioPrinter = {
      id: 'prn_1',
      studioId: 'std_test',
      deviceId: 'dev_91682106cdd31de8',
      deviceHostname: 'COUNTER-WIN-PC',
      name: 'HP LaserJet Pro',
      driverName: 'HP M126nw',
      role: 'active_bw',
      isColorSupported: false,
      supportedPaperSizes: ['A4'],
      duplexSupport: 'supported',
      status: 'online',
      isEnabled: true,
      lastSeenAt: new Date().toISOString(),
    };

    it('renders compact Print Type, Role, Printer enabled switch (On), chevron button, and real hostname', () => {
      const html = renderToStaticMarkup(
        React.createElement(PrinterRowItem, {
          printer: basePrinter,
          isUpdating: false,
          isExpanded: true,
          onToggleExpand: vi.fn(),
          onConfigPatch: vi.fn(),
        })
      );
      expect(html).toContain('aria-expanded="true"');
      expect(html).toContain('<svg');
      expect(html).toContain('B&amp;W Only');
      expect(html).toContain('Primary');
      expect(html).toContain('Printer enabled');
      expect(html).toContain('role="switch"');
      expect(html).toContain('aria-checked="true"');
      expect(html).toContain('>On<');
      expect(html).toContain('Online');
      expect(html).toContain('Host: COUNTER-WIN-PC');
      expect(html).not.toContain('dev_91682106cdd31de8');
    });

    it('renders Off switch state and Disabled badge when printer.isEnabled is false and never leaks raw deviceId', () => {
      const html = renderToStaticMarkup(
        React.createElement(PrinterRowItem, {
          printer: { ...basePrinter, deviceHostname: undefined, isEnabled: false },
          isUpdating: false,
          onConfigPatch: vi.fn(),
        })
      );
      expect(html).toContain('aria-checked="false"');
      expect(html).toContain('>Off<');
      expect(html).toContain('Disabled');
      expect(html).not.toContain('dev_91682106cdd31de8');
    });
  });

  describe('PrinterFleetTabContent removes Paper Sizes tab', () => {
    it('renders Printers and Computers tabs without separate Paper Sizes tab', () => {
      const html = renderToStaticMarkup(
        React.createElement(PrinterFleetTabContent, {
          studioId: 'std_test',
          studio: dummyStudio,
          printers: [],
          devices: [],
          customSizes: [],
          loading: false,
          updatingId: null,
          onPairAgent: vi.fn(),
          onConfirmDuplex: vi.fn(),
          onUnbindDevice: vi.fn(),
          onRefreshSizes: vi.fn(),
        })
      );
      expect(html).toContain('Printers (0)');
      expect(html).toContain('Computers (0)');
      expect(html).not.toContain('Paper Sizes (');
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
    });

    it('renders collapsed printer selector by default and expands when defaultExpandedPrinterId is set', () => {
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
      ];
      const collapsed = renderToStaticMarkup(
        React.createElement(PrinterPageSetupSection, {
          studioId: 'std_test',
          printers,
          studio: dummyStudio,
        })
      );
      expect(collapsed).toContain('HP LaserJet Pro');
      expect(collapsed).not.toContain('Supported Paper Sizes for This Printer');

      const expanded = renderToStaticMarkup(
        React.createElement(PrinterPageSetupSection, {
          studioId: 'std_test',
          printers,
          studio: dummyStudio,
          defaultExpandedPrinterId: 'prn_1',
        })
      );
      expect(expanded).toContain('Supported Paper Sizes for This Printer');
    });
  });
});
