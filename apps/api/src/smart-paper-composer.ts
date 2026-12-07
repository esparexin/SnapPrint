import { degrees, PDFDocument } from 'pdf-lib';
import sharp from 'sharp';
import { SmartPaperLayout, SmartPaperPlacement, UploadLimits } from '@snapprint/contracts';

export interface SmartPaperSourceBinary {
  mimeType: string;
  data: Uint8Array;
}

const POINTS_PER_MM = 72 / 25.4;

function getTargetFrame(placement: SmartPaperPlacement) {
  const widthMm = placement.rotationDegrees === 90 ? placement.heightMm : placement.widthMm;
  const heightMm = placement.rotationDegrees === 90 ? placement.widthMm : placement.heightMm;
  return {
    x: placement.xMm * POINTS_PER_MM,
    y: placement.yMm * POINTS_PER_MM,
    width: widthMm * POINTS_PER_MM,
    height: heightMm * POINTS_PER_MM,
  };
}

async function drawPlacement(
  output: PDFDocument,
  page: ReturnType<PDFDocument['addPage']>,
  layout: SmartPaperLayout,
  placement: SmartPaperPlacement,
  source: SmartPaperSourceBinary,
  pdfSources: Map<string, Promise<PDFDocument>>
): Promise<void> {
  const frame = getTargetFrame(placement);
  const frameBottom = layout.paperHeightMm * POINTS_PER_MM - frame.y - frame.height;
  let drawable: { width: number; height: number };
  let draw: (x: number, y: number, width: number, height: number) => void;

  if (source.mimeType === 'application/pdf') {
    let sourceDocument = pdfSources.get(placement.assetId);
    if (!sourceDocument) {
      sourceDocument = PDFDocument.load(source.data);
      pdfSources.set(placement.assetId, sourceDocument);
    }
    const sourcePage = (await sourceDocument).getPage(placement.pageNumber - 1);
    if (!sourcePage.node.Contents()) return;
    const [embedded] = await output.embedPdf(source.data, [placement.pageNumber - 1]);
    if (!embedded) throw new Error('The selected source page could not be embedded.');
    drawable = { width: embedded.width, height: embedded.height };
    draw = (x, y, width, height) =>
      page.drawPage(embedded, {
        x,
        y,
        width,
        height,
        rotate: degrees(placement.rotationDegrees),
      });
  } else if (source.mimeType.startsWith('image/')) {
    const normalized = await sharp(source.data).rotate().png().toBuffer();
    const embedded = await output.embedPng(normalized);
    drawable = { width: embedded.width, height: embedded.height };
    draw = (x, y, width, height) =>
      page.drawImage(embedded, {
        x,
        y,
        width,
        height,
        rotate: degrees(placement.rotationDegrees),
      });
  } else {
    throw new Error('Smart Paper composition only supports PDF and image source files.');
  }

  const sourceWidth = placement.rotationDegrees === 90 ? drawable.height : drawable.width;
  const sourceHeight = placement.rotationDegrees === 90 ? drawable.width : drawable.height;
  const scale = Math.min(frame.width / sourceWidth, frame.height / sourceHeight);
  const drawWidth = drawable.width * scale;
  const drawHeight = drawable.height * scale;
  const centerX = frame.x + frame.width / 2;
  const centerY = frameBottom + frame.height / 2;
  const drawX =
    placement.rotationDegrees === 90 ? centerX + drawWidth / 2 : centerX - drawWidth / 2;
  draw(drawX, centerY - drawHeight / 2, drawWidth, drawHeight);
}

export async function composeSmartPaperPdf(
  layout: SmartPaperLayout,
  sources: ReadonlyMap<string, SmartPaperSourceBinary>
): Promise<Uint8Array> {
  const output = await PDFDocument.create();
  const pdfSources = new Map<string, Promise<PDFDocument>>();
  const maxSheetNumber = Math.max(...layout.placements.map((placement) => placement.sheetNumber));
  const pointWidth = layout.paperWidthMm * POINTS_PER_MM;
  const pointHeight = layout.paperHeightMm * POINTS_PER_MM;

  for (let sheetNumber = 1; sheetNumber <= maxSheetNumber; sheetNumber++) {
    for (const side of ['front', 'back'] as const) {
      if (side === 'back' && layout.sides === 'single_sided') continue;
      const placements = layout.placements.filter(
        (placement) => placement.sheetNumber === sheetNumber && placement.side === side
      );
      if (side === 'back' && placements.length === 0) continue;

      const page = output.addPage([pointWidth, pointHeight]);
      for (const placement of placements) {
        const source = sources.get(placement.assetId);
        if (!source) throw new Error('A source asset is unavailable for composition.');
        await drawPlacement(output, page, layout, placement, source, pdfSources);
      }
    }
  }

  const composed = await output.save();
  if (composed.byteLength > UploadLimits.maxFileSize) {
    throw new Error('Composed PDF exceeds the maximum supported file size.');
  }
  return composed;
}
