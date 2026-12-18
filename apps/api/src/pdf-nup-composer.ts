import { degrees, PDFDocument } from 'pdf-lib';
import type { PagesPerSheet, PrintableMarginsMm, PrintOrientation } from '@snapprint/contracts';
import { UploadLimits } from '@snapprint/contracts';
import { chunkPagesForNUp, parsePageRange, planNUpFaceLayout } from '@snapprint/domain';

const POINTS_PER_MM = 72 / 25.4;

function normalizeQuarterRotation(angle: number): 0 | 90 | 180 | 270 {
  const step = ((Math.round(angle / 90) % 4) + 4) % 4;
  return (step * 90) as 0 | 90 | 180 | 270;
}

function getRotatedOrigin(
  centerX: number,
  centerY: number,
  drawWidth: number,
  drawHeight: number,
  rotationDegrees: 0 | 90 | 180 | 270
) {
  if (rotationDegrees === 90) return { x: centerX - drawHeight / 2, y: centerY + drawWidth / 2 };
  if (rotationDegrees === 180) return { x: centerX + drawWidth / 2, y: centerY + drawHeight / 2 };
  if (rotationDegrees === 270) return { x: centerX + drawHeight / 2, y: centerY - drawWidth / 2 };
  return { x: centerX - drawWidth / 2, y: centerY - drawHeight / 2 };
}

export async function composeNUpPdf(input: {
  sourcePdfBytes: Uint8Array;
  pageSelection: string;
  documentPageCount: number;
  pagesPerSheet: PagesPerSheet;
  requestedOrientation: PrintOrientation;
  basePaperWidthMm: number;
  basePaperHeightMm: number;
  portraitMargins?: PrintableMarginsMm;
}): Promise<{
  pdf: Uint8Array;
  sheetWidthMm: number;
  sheetHeightMm: number;
  orientation: 'portrait' | 'landscape';
  faceCount: number;
}> {
  const srcDoc = await PDFDocument.load(input.sourcePdfBytes);
  const actualCount = srcDoc.getPageCount();
  const range = parsePageRange(input.pageSelection, Math.min(input.documentPageCount, actualCount));
  if (!range.valid || range.pages.length === 0) {
    throw new Error(range.error || 'Invalid page selection for N-up composition.');
  }

  const chunks = chunkPagesForNUp(range.pages, input.pagesPerSheet);
  const outDoc = await PDFDocument.create();
  let lastWidthMm = input.basePaperWidthMm;
  let lastHeightMm = input.basePaperHeightMm;
  let lastOrientation: 'portrait' | 'landscape' = 'portrait';

  for (const chunk of chunks) {
    const facePages = chunk.map((pageNum) => srcDoc.getPage(pageNum - 1));
    const pageMeta = facePages.map((srcPage) => {
      const box = srcPage.getCropBox();
      const rot = normalizeQuarterRotation(srcPage.getRotation().angle);
      const visW = rot === 90 || rot === 270 ? box.height : box.width;
      const visH = rot === 90 || rot === 270 ? box.width : box.height;
      return {
        srcPage,
        rot,
        widthMm: visW / POINTS_PER_MM,
        heightMm: visH / POINTS_PER_MM,
      };
    });

    const plan = planNUpFaceLayout({
      pagesPerSheet: input.pagesPerSheet,
      requestedOrientation: input.requestedOrientation,
      pageSizesMm: pageMeta.map((p) => ({ widthMm: p.widthMm, heightMm: p.heightMm })),
      basePaperWidthMm: input.basePaperWidthMm,
      basePaperHeightMm: input.basePaperHeightMm,
      portraitMargins: input.portraitMargins,
    });
    lastWidthMm = plan.sheetWidthMm;
    lastHeightMm = plan.sheetHeightMm;
    lastOrientation = plan.orientation;

    const outPage = outDoc.addPage([
      plan.sheetWidthMm * POINTS_PER_MM,
      plan.sheetHeightMm * POINTS_PER_MM,
    ]);

    for (const slot of plan.slots) {
      const meta = pageMeta[slot.slotIndex];
      if (!meta || !meta.srcPage.node.Contents()) continue;
      const embedded = await outDoc.embedPage(meta.srcPage);
      const frameW = slot.widthMm * POINTS_PER_MM;
      const frameH = slot.heightMm * POINTS_PER_MM;
      const quarterTurn = meta.rot === 90 || meta.rot === 270;
      const unrotW = quarterTurn ? frameH : frameW;
      const unrotH = quarterTurn ? frameW : frameH;
      const centerX = slot.xMm * POINTS_PER_MM + frameW / 2;
      const centerY = (plan.sheetHeightMm - slot.yMmFromTop) * POINTS_PER_MM - frameH / 2;
      const origin = getRotatedOrigin(centerX, centerY, unrotW, unrotH, meta.rot);
      outPage.drawPage(embedded, {
        x: origin.x,
        y: origin.y,
        width: unrotW,
        height: unrotH,
        rotate: degrees((360 - meta.rot) % 360),
      });
    }
  }

  const composed = await outDoc.save();
  if (composed.byteLength > UploadLimits.maxFileSize) {
    throw new Error('Composed N-up PDF exceeds the maximum supported file size.');
  }
  return {
    pdf: composed,
    sheetWidthMm: lastWidthMm,
    sheetHeightMm: lastHeightMm,
    orientation: lastOrientation,
    faceCount: chunks.length,
  };
}
