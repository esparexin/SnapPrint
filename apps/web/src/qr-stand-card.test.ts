import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import QRCode from 'qrcode';
import { describe, expect, it, vi } from 'vitest';
import { buildPermanentStudioUrl } from '@snapprint/domain';
import {
  DEFAULT_QR_STAND_SIZE,
  QR_STAND_BRANDING,
  QR_STAND_PRESETS,
  formatStandDimensions,
  getQrStandPreset,
  resolveQrUnavailableReason,
  wrapShopNameLines,
} from './qr-stand-card.js';
import { buildBrandedStandCardSvg, generateStudioQrArtwork } from './qr-stand-export.js';
import { StudioQrActions } from '../app/components/studio-qr-actions.js';
import { StudioQrPreviewBox } from '../app/components/studio-qr-preview-box.js';
import { StudioQrSizeSelector } from '../app/components/studio-qr-size-selector.js';
import { StudioQrStandCard } from '../app/components/studio-qr-stand-card.js';

const render = untypedRenderToStaticMarkup as (el: React.ReactElement) => string;

describe('QR Stand Card Presets, Layout & Export', () => {
  it('defines portrait presets for 80x120, 100x150, and 120x180 mm with 2:3 ratio', () => {
    expect(QR_STAND_PRESETS.map((p) => [p.id, p.widthMm, p.heightMm])).toEqual([
      ['small', 80, 120],
      ['medium', 100, 150],
      ['large', 120, 180],
    ]);
    expect(DEFAULT_QR_STAND_SIZE).toBe('medium');
    for (const preset of QR_STAND_PRESETS) {
      expect(preset.heightMm / preset.widthMm).toBeCloseTo(1.5, 4);
      expect(preset.safeMarginMm).toBeGreaterThanOrEqual(6);
      expect(preset.qrBoxMm).toBeGreaterThan(preset.qrSizeMm);
    }
  });

  it('generates crisp vector QR artwork with 4-module quiet zone encoding canonical shop URL', async () => {
    const canonicalUrl = buildPermanentStudioUrl('https://snap.palnadu.dev', 'koramangala-xerox');
    const artwork = await generateStudioQrArtwork(canonicalUrl);
    expect(artwork.svg).toContain('<svg');
    expect(artwork.svg).toContain('shape-rendering="crispEdges"');
    expect(artwork.png).toMatch(/^data:image\/png;base64,/);

    const viewBoxMatch = artwork.svg.match(/viewBox="0 0 (\d+) (\d+)"/);
    expect(viewBoxMatch).not.toBeNull();
    const totalModules = Number(viewBoxMatch?.[1]);
    const qrData = QRCode.create(canonicalUrl, { errorCorrectionLevel: 'M' });
    expect(totalModules - qrData.modules.size).toBe(8);
  });

  it('builds exact physical mm SVGs across all presets with approved brand hierarchy', async () => {
    const canonicalUrl = buildPermanentStudioUrl('https://snap.palnadu.dev', 'sri-lakshmi-prints');
    const { svg: qrSvg } = await generateStudioQrArtwork(canonicalUrl);

    for (const preset of QR_STAND_PRESETS) {
      const cardSvg = buildBrandedStandCardSvg({
        preset,
        shopName: 'Sri Lakshmi Digital & Xerox',
        qrSvgMarkup: qrSvg,
        logoDataUrl: 'data:image/png;base64,abc123',
      });

      expect(cardSvg).toContain(`width="${preset.widthMm}mm" height="${preset.heightMm}mm"`);
      expect(cardSvg).toContain(`viewBox="0 0 ${preset.widthMm} ${preset.heightMm}"`);
      expect(cardSvg).toContain('data:image/png;base64,abc123');
      expect(cardSvg).toContain('Scan to Print');
      expect(cardSvg).toContain('Sri Lakshmi Digital &amp;');
      expect(cardSvg).toContain('Xerox');
      expect(cardSvg).toContain('Scan • Upload • Print');
      expect(cardSvg).toContain('Powered by ');
      expect(cardSvg).toContain('palnadu.dev');

      const scanIdx = cardSvg.indexOf('Scan to Print');
      const qrIdx = cardSvg.indexOf('shape-rendering="crispEdges"');
      const nameIdx = cardSvg.indexOf('Sri Lakshmi Digital &amp;');
      const instrIdx = cardSvg.indexOf('Scan • Upload • Print');
      const footerIdx = cardSvg.indexOf('palnadu.dev');
      expect(scanIdx).toBeLessThan(qrIdx);
      expect(qrIdx).toBeLessThan(nameIdx);
      expect(nameIdx).toBeLessThan(instrIdx);
      expect(instrIdx).toBeLessThan(footerIdx);
    }
  });

  it('wraps long shop names cleanly without losing readability', () => {
    const longName =
      'Sri Venkateswara Super Fast Digital Color Xerox & Lamination Center Main Road Branch';
    const wrapped = wrapShopNameLines(longName);
    expect(wrapped.lines.length).toBeGreaterThan(1);
    expect(wrapped.lines.length).toBeLessThanOrEqual(3);
    expect(wrapped.fontSizeMm).toBe(3);
  });

  it('renders StudioQrStandCard and StudioQrSizeSelector with consistent dimensions and branding', () => {
    const preset = getQrStandPreset('small');
    const cardHtml = render(
      React.createElement(StudioQrStandCard, {
        preset,
        shopName: 'Palnadu Copy Center',
        svgMarkup: '<svg viewBox="0 0 37 37"><path d="M4 4h1"/></svg>',
        mode: 'print',
      })
    );
    expect(cardHtml).toContain(`width:${preset.widthMm}mm`);
    expect(cardHtml).toContain(`height:${preset.heightMm}mm`);
    expect(cardHtml).toContain(QR_STAND_BRANDING.logoPath);
    expect(cardHtml).toContain('Scan to Print');
    expect(cardHtml).toContain('Palnadu Copy Center');
    expect(cardHtml).toContain('Scan • Upload • Print');
    expect(cardHtml).toContain('Powered by ');
    expect(cardHtml).toContain('palnadu.dev');

    const selectorHtml = render(
      React.createElement(StudioQrSizeSelector, {
        selectedSize: 'small',
        onSelectSize: vi.fn(),
        activePreset: preset,
      })
    );
    expect(selectorHtml).toContain(formatStandDimensions(preset));
    expect(selectorHtml).toContain('QR area:');
    expect(selectorHtml).toContain('52 × 52 mm');
    expect(selectorHtml).toContain('Portrait');
  });

  it('handles unavailable slug/shop details gracefully without rendering misleading card artwork', () => {
    const reasonMissingSlug = resolveQrUnavailableReason({
      studioError: null,
      qrError: null,
      studioLoading: false,
      resolvedSlug: '',
      resolvedName: 'My Shop',
    });
    expect(reasonMissingSlug).toContain('slug is unavailable');

    const previewHtml = render(
      React.createElement(StudioQrPreviewBox, {
        preset: getQrStandPreset('medium'),
        shopName: '',
        svgMarkup: '',
        canonicalUrl: '',
        isLoading: false,
        unavailableReason: reasonMissingSlug,
      })
    );
    expect(previewHtml).toContain('Shop storefront slug is unavailable.');
    expect(previewHtml).not.toContain('data-stand-card-mode');
    expect(previewHtml).toContain('Unavailable');

    const actionsHtml = render(
      React.createElement(StudioQrActions, {
        copied: false,
        hasUrl: false,
        hasSvg: false,
        hasPng: false,
        canPrintCard: false,
        actionError: 'Export failed.',
        onCopy: vi.fn(),
        onDownloadSvg: vi.fn(),
        onDownloadPng: vi.fn(),
        onDownloadCardSvg: vi.fn(),
        onPrint: vi.fn(),
      })
    );
    expect(actionsHtml).toContain('Export failed.');
    expect(actionsHtml).toContain('Print Stand Card');
    expect(actionsHtml).toContain('Download Stand Card SVG');
    expect(actionsHtml).toContain('Copy Studio URL');
    expect(actionsHtml).toContain('Download PNG (1024px)');
    expect(actionsHtml).toContain('Download Vector SVG');
    expect(actionsHtml.match(/disabled=""/g)?.length).toBe(5);
  });
});
