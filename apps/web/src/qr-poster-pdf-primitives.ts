import { PDFFont, PDFPage, rgb } from 'pdf-lib';
import QRCode from 'qrcode';

export const POINTS_PER_MM = 72 / 25.4;
export const mmToPt = (mm: number) => mm * POINTS_PER_MM;

export function hexToRgb(hex: string) {
  const n = parseInt(hex.replace('#', ''), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

export function drawCenteredVectorLines(
  page: PDFPage,
  lines: readonly string[],
  font: PDFFont,
  colorHex: string,
  box: { xPt: number; yPt: number; wPt: number; hPt: number; fontPt: number; lineHeight?: number }
) {
  if (lines.length === 0) return;
  let sizePt = box.fontPt;
  const maxWidth = box.wPt * 0.92;
  const widest = Math.max(...lines.map((l) => font.widthOfTextAtSize(l, sizePt)), 1);
  if (widest > maxWidth) sizePt = sizePt * (maxWidth / widest);

  const stepPt = sizePt * (box.lineHeight ?? 1.2);
  const topBaselineY = box.yPt + (box.hPt + stepPt * lines.length) / 2 - sizePt * 0.85;
  const color = hexToRgb(colorHex);

  lines.forEach((line, idx) => {
    const w = font.widthOfTextAtSize(line, sizePt);
    page.drawText(line, {
      x: box.xPt + (box.wPt - w) / 2,
      y: topBaselineY - idx * stepPt,
      size: sizePt,
      font,
      color,
    });
  });
}

export function drawVectorQr(
  page: PDFPage,
  canonicalUrl: string,
  originXPt: number,
  originYPt: number,
  qrSizePt: number
) {
  const qr = QRCode.create(canonicalUrl, { errorCorrectionLevel: 'M' });
  const count = qr.modules.size;
  const quiet = 4;
  const modPt = qrSizePt / (count + quiet * 2);
  const black = rgb(0, 0, 0);

  for (let row = 0; row < count; row++) {
    let runStart = -1;
    for (let col = 0; col <= count; col++) {
      const dark = col < count && Boolean(qr.modules.get(row, col));
      if (dark && runStart === -1) runStart = col;
      else if (!dark && runStart !== -1) {
        page.drawRectangle({
          x: originXPt + (runStart + quiet) * modPt,
          y: originYPt + qrSizePt - (row + quiet + 1) * modPt,
          width: (col - runStart) * modPt,
          height: modPt,
          color: black,
        });
        runStart = -1;
      }
    }
  }
}
