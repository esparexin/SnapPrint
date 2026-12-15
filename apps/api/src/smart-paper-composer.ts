import { degrees, PDFDocument, PDFImage } from 'pdf-lib';
import sharp from 'sharp';
import { SmartPaperLayout, SmartPaperPlacement, UploadLimits } from '@snapprint/contracts';

export interface SmartPaperSourceBinary {
  mimeType: string;
  data: Uint8Array;
}

const POINTS_PER_MM = 72 / 25.4;

function getTargetFrame(placement: SmartPaperPlacement) {
  const quarterTurn = placement.rotationDegrees === 90 || placement.rotationDegrees === 270;
  const widthMm = quarterTurn ? placement.heightMm : placement.widthMm;
  const heightMm = quarterTurn ? placement.widthMm : placement.heightMm;
  return {
    x: placement.xMm * POINTS_PER_MM,
    y: placement.yMm * POINTS_PER_MM,
    width: widthMm * POINTS_PER_MM,
    height: heightMm * POINTS_PER_MM,
  };
}

function getRotatedOrigin(
  centerX: number,
  centerY: number,
  drawWidth: number,
  drawHeight: number,
  rotationDegrees: SmartPaperPlacement['rotationDegrees']
) {
  // CSS rotate(90deg) is clockwise; pdf-lib degrees() is counter-clockwise (90deg CW = 270deg CCW).
  if (rotationDegrees === 90) return { x: centerX - drawHeight / 2, y: centerY + drawWidth / 2 };
  if (rotationDegrees === 180) return { x: centerX + drawWidth / 2, y: centerY + drawHeight / 2 };
  if (rotationDegrees === 270) return { x: centerX + drawHeight / 2, y: centerY - drawWidth / 2 };
  return { x: centerX - drawWidth / 2, y: centerY - drawHeight / 2 };
}

function normalizeQuarterRotation(angle: number): SmartPaperPlacement['rotationDegrees'] {
  const step = ((Math.round(angle / 90) % 4) + 4) % 4;
  return (step * 90) as SmartPaperPlacement['rotationDegrees'];
}

function mapVisualCropToPdfBox(
  cropBox: { x: number; y: number; width: number; height: number },
  crop: NonNullable<SmartPaperPlacement['crop']>,
  pageRotation: SmartPaperPlacement['rotationDegrees']
) {
  const u0 = crop.xRatio;
  const u1 = crop.xRatio + crop.widthRatio;
  const v0 = crop.yRatio;
  const v1 = crop.yRatio + crop.heightRatio;
  let nx0 = u0;
  let nx1 = u1;
  let ny0 = v0;
  let ny1 = v1;
  if (pageRotation === 90) {
    nx0 = v0;
    nx1 = v1;
    ny0 = 1 - u1;
    ny1 = 1 - u0;
  } else if (pageRotation === 180) {
    nx0 = 1 - u1;
    nx1 = 1 - u0;
    ny0 = 1 - v1;
    ny1 = 1 - v0;
  } else if (pageRotation === 270) {
    nx0 = 1 - v1;
    nx1 = 1 - v0;
    ny0 = u0;
    ny1 = u1;
  }
  return {
    left: cropBox.x + nx0 * cropBox.width,
    right: cropBox.x + nx1 * cropBox.width,
    top: cropBox.y + (1 - ny0) * cropBox.height,
    bottom: cropBox.y + (1 - ny1) * cropBox.height,
  };
}

function toPdfClockwiseDegrees(rotationDegrees: SmartPaperPlacement['rotationDegrees']): number {
  return (360 - rotationDegrees) % 360;
}

async function drawPlacement(
  output: PDFDocument,
  page: ReturnType<PDFDocument['addPage']>,
  layout: SmartPaperLayout,
  placement: SmartPaperPlacement,
  source: SmartPaperSourceBinary,
  pdfSources: Map<string, Promise<PDFDocument>>,
  images: Map<string, PDFImage>
): Promise<void> {
  const frame = getTargetFrame(placement);
  const frameBottom = layout.paperHeightMm * POINTS_PER_MM - frame.y - frame.height;
  let effectiveRotation = placement.rotationDegrees;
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
    const cropBox = sourcePage.getCropBox();
    const pageRot = normalizeQuarterRotation(sourcePage.getRotation().angle);
    effectiveRotation = normalizeQuarterRotation(placement.rotationDegrees + pageRot);
    const crop = placement.crop;
    const embedded = crop
      ? await output.embedPage(sourcePage, mapVisualCropToPdfBox(cropBox, crop, pageRot))
      : await output.embedPage(sourcePage);
    if (!embedded) throw new Error('The selected source page could not be embedded.');
    drawable = { width: embedded.width, height: embedded.height };
    draw = (x, y, width, height) =>
      page.drawPage(embedded, {
        x,
        y,
        width,
        height,
        rotate: degrees(toPdfClockwiseDegrees(effectiveRotation)),
      });
  } else if (source.mimeType.startsWith('image/')) {
    // Geometry is applied when drawing; only source pixels and crop affect the embedding.
    // Color mode is constant within this output document. Never share PDFImage across outputs.
    const crop = placement.crop;
    const imageKey = JSON.stringify([
      placement.assetId,
      crop ? [crop.xRatio, crop.yRatio, crop.widthRatio, crop.heightRatio] : null,
    ]);
    let embedded = images.get(imageKey);
    if (!embedded) {
      const orientedBuffer = await sharp(source.data).rotate().toBuffer();
      let pipeline = sharp(orientedBuffer);
      if (layout.colorMode === 'black_and_white') pipeline = pipeline.grayscale();
      if (placement.crop) {
        const meta = await pipeline.metadata();
        const imgW = meta.width ?? 1;
        const imgH = meta.height ?? 1;
        const left = Math.max(0, Math.min(imgW - 1, Math.round(placement.crop.xRatio * imgW)));
        const top = Math.max(0, Math.min(imgH - 1, Math.round(placement.crop.yRatio * imgH)));
        const width = Math.max(
          1,
          Math.min(imgW - left, Math.round(placement.crop.widthRatio * imgW))
        );
        const height = Math.max(
          1,
          Math.min(imgH - top, Math.round(placement.crop.heightRatio * imgH))
        );
        pipeline = pipeline.extract({ left, top, width, height });
      }
      const normalized = await pipeline.png().toBuffer();
      embedded = await output.embedPng(normalized);
      images.set(imageKey, embedded);
    }
    drawable = { width: embedded.width, height: embedded.height };
    draw = (x, y, width, height) =>
      page.drawImage(embedded, {
        x,
        y,
        width,
        height,
        rotate: degrees(toPdfClockwiseDegrees(placement.rotationDegrees)),
      });
  } else {
    throw new Error('Smart Paper composition only supports PDF and image source files.');
  }

  const quarterTurn = effectiveRotation === 90 || effectiveRotation === 270;
  const sourceWidth = quarterTurn ? drawable.height : drawable.width;
  const sourceHeight = quarterTurn ? drawable.width : drawable.height;
  const scale = Math.min(frame.width / sourceWidth, frame.height / sourceHeight);
  const drawWidth = drawable.width * scale;
  const drawHeight = drawable.height * scale;
  const centerX = frame.x + frame.width / 2;
  const centerY = frameBottom + frame.height / 2;
  const origin = getRotatedOrigin(centerX, centerY, drawWidth, drawHeight, effectiveRotation);
  draw(origin.x, origin.y, drawWidth, drawHeight);
}

export async function composeSmartPaperPdf(
  layout: SmartPaperLayout,
  sources: ReadonlyMap<string, SmartPaperSourceBinary>
): Promise<Uint8Array> {
  const output = await PDFDocument.create();
  const pdfSources = new Map<string, Promise<PDFDocument>>();
  const images = new Map<string, PDFImage>();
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
        await drawPlacement(output, page, layout, placement, source, pdfSources, images);
      }
    }
  }

  const composed = await output.save();
  if (composed.byteLength > UploadLimits.maxFileSize) {
    throw new Error('Composed PDF exceeds the maximum supported file size.');
  }
  return composed;
}
