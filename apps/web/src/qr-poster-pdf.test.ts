import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import {
  buildPermanentStudioUrl,
  computePosterLayoutModel,
  getPosterTheme,
  planPosterSheetTiling,
  POSTER_THEMES,
} from '@snapprint/domain';
import { buildPosterPdfFilename, generatePosterPdfBytes } from './qr-poster-pdf.js';
import type { PosterTextRasterizer } from './qr-poster-pdf-text.js';
import { StudioQrPosterCard } from '../app/components/studio-qr-poster-card.js';

const render = untypedRenderToStaticMarkup as (el: React.ReactElement) => string;
const PT_PER_MM = 72 / 25.4;
const ONE_PIXEL_PNG = Uint8Array.from(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
    'base64'
  )
);

const stubRasterizer: PosterTextRasterizer = async () => ({
  pngBytes: ONE_PIXEL_PNG,
  widthPx: 1,
  heightPx: 1,
});

describe('QR Poster Rendering & PDF Export', () => {
  it('renders approved Telugu content hierarchy without snap.palnadu.dev or extra clutter', () => {
    const model = computePosterLayoutModel({
      paperId: 'A4',
      orientation: 'portrait',
      shopName: 'Sri Sai Xerox & Print Center',
    });
    const html = render(
      React.createElement(StudioQrPosterCard, {
        model,
        theme: getPosterTheme('royal_blue'),
        svgMarkup: '<svg viewBox="0 0 41 41"><path d="M4 4h1"/></svg>',
        mode: 'print',
      })
    );

    expect(html).toContain('Sri Sai Xerox &amp; Print');
    expect(html).toContain('Center');
    expect(html).toContain('ప్రింట్ కావాలా?');
    expect(html).toContain('మీ మొబైల్ నుంచే ప్రింట్ చేయండి');
    expect(html).toContain('ఇక్కడ స్కాన్ చేయండి');
    expect(html).toContain('ఫోటోలు • PDF • డాక్యుమెంట్లు');
    expect(html).toContain('Powered by ');
    expect(html).toContain('palnadu.dev');
    expect(html).toContain('9030787819 | 9032467009');
    expect(html).not.toContain('snap.palnadu.dev');

    const shopIdx = html.indexOf('Sri Sai Xerox &amp; Print');
    const headlineIdx = html.indexOf('ప్రింట్ కావాలా?');
    const qrIdx = html.indexOf('<svg');
    const scanIdx = html.indexOf('ఇక్కడ స్కాన్ చేయండి');
    const footerIdx = html.indexOf('palnadu.dev');
    expect(shopIdx).toBeLessThan(headlineIdx);
    expect(headlineIdx).toBeLessThan(qrIdx);
    expect(qrIdx).toBeLessThan(scanIdx);
    expect(scanIdx).toBeLessThan(footerIdx);
  });

  it('generates PDFs with exact physical dimensions across portrait, landscape, custom, and multi-up sheets', async () => {
    const canonicalUrl = buildPermanentStudioUrl('https://snap.palnadu.dev', 'sri-sai-xerox');
    const cases: Array<{
      paperId: string;
      orientation: 'portrait' | 'landscape';
      sheetTarget: 'single' | 'A4';
      custom?: { width: number; height: number; unit: 'in' | 'mm' | 'cm' };
      expectedW: number;
      expectedH: number;
    }> = [
      {
        paperId: 'A4',
        orientation: 'portrait',
        sheetTarget: 'single',
        expectedW: 210,
        expectedH: 297,
      },
      {
        paperId: 'A4',
        orientation: 'landscape',
        sheetTarget: 'single',
        expectedW: 297,
        expectedH: 210,
      },
      {
        paperId: 'A3',
        orientation: 'portrait',
        sheetTarget: 'single',
        expectedW: 297,
        expectedH: 420,
      },
      {
        paperId: 'tabloid',
        orientation: 'landscape',
        sheetTarget: 'single',
        expectedW: 431.8,
        expectedH: 279.4,
      },
      {
        paperId: 'custom',
        orientation: 'portrait',
        sheetTarget: 'single',
        custom: { width: 10, height: 15, unit: 'in' },
        expectedW: 254,
        expectedH: 381,
      },
      {
        paperId: 'qr_small',
        orientation: 'portrait',
        sheetTarget: 'A4',
        expectedW: 210,
        expectedH: 297,
      },
    ];

    for (const tc of cases) {
      const model = computePosterLayoutModel({
        paperId: tc.paperId,
        orientation: tc.orientation,
        shopName: 'Sri Sai Xerox',
        custom: tc.custom,
      });
      const tiling = planPosterSheetTiling({
        target: tc.sheetTarget,
        tileWidthMm: model.sheetWidthMm,
        tileHeightMm: model.sheetHeightMm,
      });
      const bytes = await generatePosterPdfBytes({
        model,
        tiling,
        theme: getPosterTheme('royal_blue'),
        canonicalUrl,
        rasterizeText: stubRasterizer,
      });

      const doc = await PDFDocument.load(bytes);
      expect(doc.getPageCount()).toBe(1);
      const { width, height } = doc.getPage(0).getSize();
      expect(width).toBeCloseTo(tc.expectedW * PT_PER_MM, 1);
      expect(height).toBeCloseTo(tc.expectedH * PT_PER_MM, 1);
    }
  });

  it('supports all 6 colour themes and Telugu shop names in PDF export', async () => {
    const canonicalUrl = buildPermanentStudioUrl('https://snap.palnadu.dev', 'telugu-print-hub');
    const model = computePosterLayoutModel({
      paperId: 'A4',
      orientation: 'portrait',
      shopName: 'శ్రీ సాయి డిజిటల్ ప్రింట్ సెంటర్',
    });
    const tiling = planPosterSheetTiling({
      target: 'single',
      tileWidthMm: model.sheetWidthMm,
      tileHeightMm: model.sheetHeightMm,
    });

    for (const theme of POSTER_THEMES) {
      const bytes = await generatePosterPdfBytes({
        model,
        tiling,
        theme,
        canonicalUrl,
        rasterizeText: stubRasterizer,
      });
      expect(bytes.length).toBeGreaterThan(500);
    }

    expect(buildPosterPdfFilename('Sri Sai Xerox!', model, tiling)).toBe(
      'sri-sai-xerox--qr-poster-a4-portrait.pdf'
    );
  });
});
