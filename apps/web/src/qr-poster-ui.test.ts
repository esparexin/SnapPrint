import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { computePosterLayoutModel, getPosterTheme, planPosterSheetTiling } from '@snapprint/domain';
import { StudioQrPosterControls } from '../app/components/studio-qr-poster-controls.js';
import { StudioQrPosterPreview } from '../app/components/studio-qr-poster-preview.js';
import { StudioQrPosterSheet } from '../app/components/studio-qr-poster-sheet.js';
import { StudioQrActions } from '../app/components/studio-qr-actions.js';

const render = untypedRenderToStaticMarkup as (el: React.ReactElement) => string;

describe('QR Poster UI Controls, Multi-Up Sheet Preview & Preserved Actions', () => {
  it('renders accessible controls, multi-up sheet preview, and preserves existing QR actions', () => {
    const model = computePosterLayoutModel({
      paperId: 'A6',
      orientation: 'portrait',
      shopName: 'Guntur Print Point',
    });
    const tiling = planPosterSheetTiling({
      target: 'A4',
      tileWidthMm: model.sheetWidthMm,
      tileHeightMm: model.sheetHeightMm,
    });
    const controlsHtml = render(
      React.createElement(StudioQrPosterControls, {
        paperId: 'custom',
        orientation: 'portrait',
        themeId: 'royal_blue',
        sheetTarget: 'A4',
        sheetOptions: [
          { target: 'single', label: 'Single Poster', countPerSheet: 1 },
          { target: 'A4', label: '2 per A4 Sheet', countPerSheet: 2 },
        ],
        customWidth: '210',
        customHeight: '297',
        customUnit: 'mm',
        model,
        onPaperIdChange: vi.fn(),
        onOrientationChange: vi.fn(),
        onThemeChange: vi.fn(),
        onSheetTargetChange: vi.fn(),
        onCustomWidthChange: vi.fn(),
        onCustomHeightChange: vi.fn(),
        onCustomUnitChange: vi.fn(),
      })
    );
    expect(controlsHtml).toContain('for="qr-poster-paper-size"');
    expect(controlsHtml).toContain('id="qr-poster-paper-size"');
    expect(controlsHtml).toContain('for="qr-poster-custom-width"');
    expect(controlsHtml).toContain('for="qr-poster-custom-height"');
    expect(controlsHtml).toContain('for="qr-poster-custom-unit"');
    expect(controlsHtml).toContain('for="qr-poster-sheet-target"');
    expect(controlsHtml).toContain('font-size:16px');
    expect(controlsHtml).toContain('Classic Black &amp; White');

    const sheetHtml = render(
      React.createElement(StudioQrPosterSheet, {
        model,
        tiling,
        theme: getPosterTheme('emerald_green'),
        svgMarkup: '<svg viewBox="0 0 41 41"><path d="M4 4h1"/></svg>',
        mode: 'preview',
        previewScale: 1,
      })
    );
    expect(sheetHtml).toContain(`data-poster-tile-count="${tiling.countPerSheet}"`);

    const previewHtml = render(
      React.createElement(StudioQrPosterPreview, {
        model,
        tiling,
        theme: getPosterTheme('royal_blue'),
        svgMarkup: '',
        canonicalUrl: '',
        isLoading: false,
        unavailableReason: 'Shop storefront slug is unavailable.',
      })
    );
    expect(previewHtml).toContain('Shop storefront slug is unavailable.');

    const actionsHtml = render(
      React.createElement(StudioQrActions, {
        copied: false,
        hasUrl: true,
        hasSvg: true,
        hasPng: true,
        canPrintCard: true,
        actionError: null,
        printLabel: 'Print Poster',
        onDownloadPdf: vi.fn(),
        onCopy: vi.fn(),
        onDownloadSvg: vi.fn(),
        onDownloadPng: vi.fn(),
        onDownloadCardSvg: vi.fn(),
        onPrint: vi.fn(),
      })
    );
    expect(actionsHtml).toContain('Print Poster');
    expect(actionsHtml).toContain('Download PDF');
    expect(actionsHtml).toContain('Copy Studio URL');
    expect(actionsHtml).toContain('Download PNG (1024px)');
    expect(actionsHtml).toContain('Download Vector SVG');
    expect(actionsHtml).toContain('Download Stand Card SVG');
  });
});
