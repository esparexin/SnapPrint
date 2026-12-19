import { PDFDocument, PDFImage, StandardFonts, rgb } from 'pdf-lib';
import {
  POSTER_TELUGU_CONTENT,
  PosterLayoutModel,
  PosterSheetTilingPlan,
  PosterTheme,
} from '@snapprint/domain';
import { drawPosterTile, mmToPt } from './qr-poster-pdf-draw';
import {
  PosterTextRasterizer,
  RasterizedTextImage,
  rasterizePosterTextBrowser,
} from './qr-poster-pdf-text';
import { triggerDownload } from './qr-stand-export';

export interface GeneratePosterPdfInput {
  model: PosterLayoutModel;
  tiling: PosterSheetTilingPlan;
  theme: PosterTheme;
  canonicalUrl: string;
  rasterizeText?: PosterTextRasterizer;
}

function isWinAnsiSafe(text: string): boolean {
  return !/[^\u0020-\u007E]/.test(text);
}

export async function generatePosterPdfBytes({
  model,
  tiling,
  theme,
  canonicalUrl,
  rasterizeText = rasterizePosterTextBrowser,
}: GeneratePosterPdfInput): Promise<Uint8Array> {
  if (!model.isValid || !canonicalUrl || model.shopNameLines.length === 0) {
    throw new Error('Poster configuration or shop details are invalid for PDF export.');
  }

  const pdfDoc = await PDFDocument.create();
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const sheetWPt = mmToPt(tiling.sheetWidthMm);
  const sheetHPt = mmToPt(tiling.sheetHeightMm);
  const page = pdfDoc.addPage([sheetWPt, sheetHPt]);

  page.drawRectangle({ x: 0, y: 0, width: sheetWPt, height: sheetHPt, color: rgb(1, 1, 1) });

  const shopIsAscii = model.shopNameLines.every(isWinAnsiSafe);
  const embedIfPresent = async (img: RasterizedTextImage | null): Promise<PDFImage | null> =>
    img ? pdfDoc.embedPng(img.pngBytes) : null;

  const [shopImg, headlineImg, subheadlineImg, scanImg, formatsImg] = await Promise.all([
    shopIsAscii
      ? Promise.resolve(null)
      : embedIfPresent(
          await rasterizeText({
            lines: model.shopNameLines,
            widthMm: model.headerRect.widthMm - model.paddingMm * 2,
            heightMm: model.headerRect.heightMm * 0.85,
            fontMm: model.shopNameFontMm,
            color: theme.headerText,
            fontWeight: 800,
          })
        ),
    embedIfPresent(
      await rasterizeText({
        lines: [POSTER_TELUGU_CONTENT.headline],
        widthMm: model.pitchRect.widthMm,
        heightMm: model.pitchRect.heightMm * 0.56,
        fontMm: model.headlineFontMm,
        color: theme.scanAccent,
        fontWeight: 800,
      })
    ),
    embedIfPresent(
      await rasterizeText({
        lines: [POSTER_TELUGU_CONTENT.subheadline],
        widthMm: model.pitchRect.widthMm,
        heightMm: model.pitchRect.heightMm * 0.4,
        fontMm: model.subheadlineFontMm,
        color: theme.scanText,
        fontWeight: 600,
      })
    ),
    embedIfPresent(
      await rasterizeText({
        lines: [POSTER_TELUGU_CONTENT.scanLabel],
        widthMm: model.scanRect.widthMm - model.paddingMm,
        heightMm: model.scanRect.heightMm * 0.52,
        fontMm: model.scanFontMm,
        color: theme.scanAccent,
        fontWeight: 800,
      })
    ),
    embedIfPresent(
      await rasterizeText({
        lines: [POSTER_TELUGU_CONTENT.supportedFormats],
        widthMm: model.scanRect.widthMm - model.paddingMm,
        heightMm: model.scanRect.heightMm * 0.4,
        fontMm: model.formatsFontMm,
        color: theme.scanText,
        fontWeight: 600,
      })
    ),
  ]);

  const images = { shopImg, headlineImg, subheadlineImg, scanImg, formatsImg };
  const isTiled = tiling.countPerSheet > 1;

  for (const tile of tiling.tiles) {
    drawPosterTile({
      page,
      sheetHPt,
      tx: tile.xMm,
      ty: tile.yMm,
      model,
      theme,
      canonicalUrl,
      shopIsAscii,
      isTiled,
      fontBold,
      fontRegular,
      images,
    });
  }

  return new Uint8Array(await pdfDoc.save());
}

export function buildPosterPdfFilename(
  slug: string,
  model: PosterLayoutModel,
  tiling: PosterSheetTilingPlan
): string {
  const safeSlug =
    slug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-') || 'shop';
  const safePaper = model.paperId.toLowerCase().replace(/[^a-z0-9_-]+/g, '-');
  const suffix =
    tiling.countPerSheet > 1
      ? `-${tiling.countPerSheet}up-${tiling.target.toLowerCase()}`
      : `-${model.orientation}`;
  return `${safeSlug}-qr-poster-${safePaper}${suffix}.pdf`;
}

export async function downloadPosterPdf(
  slug: string,
  input: GeneratePosterPdfInput
): Promise<void> {
  const bytes = await generatePosterPdfBytes(input);
  const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
  const href = URL.createObjectURL(blob);
  triggerDownload(href, buildPosterPdfFilename(slug, input.model, input.tiling), true);
}
