export interface RasterizedTextImage {
  pngBytes: Uint8Array;
  widthPx: number;
  heightPx: number;
}

export type PosterTextRasterizer = (input: {
  lines: readonly string[];
  widthMm: number;
  heightMm: number;
  fontMm: number;
  color: string;
  fontWeight?: number;
  lineHeight?: number;
}) => Promise<RasterizedTextImage | null>;

const TELUGU_FONT_STACK =
  "'Noto Sans Telugu', 'Nirmala UI', 'Kohinoor Telugu', 'Gautami', 'Plus Jakarta Sans', sans-serif";

export const rasterizePosterTextBrowser: PosterTextRasterizer = async ({
  lines,
  widthMm,
  heightMm,
  fontMm,
  color,
  fontWeight = 700,
  lineHeight = 1.22,
}) => {
  if (typeof document === 'undefined' || lines.length === 0) return null;
  const maxDimPx = 2200;
  const targetDpiScale = 400 / 25.4;
  const maxMm = Math.max(1, widthMm, heightMm);
  const pxPerMm = Math.min(targetDpiScale, maxDimPx / maxMm);
  const widthPx = Math.max(16, Math.round(widthMm * pxPerMm));
  const heightPx = Math.max(16, Math.round(heightMm * pxPerMm));

  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = heightPx;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  if (typeof document.fonts?.ready === 'object') {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with available system fonts
    }
  }

  let fontPx = Math.max(8, fontMm * pxPerMm);
  ctx.font = `${fontWeight} ${fontPx}px ${TELUGU_FONT_STACK}`;
  const widest = Math.max(...lines.map((line) => ctx.measureText(line).width), 1);
  if (widest > widthPx * 0.94) {
    fontPx = fontPx * ((widthPx * 0.94) / widest);
    ctx.font = `${fontWeight} ${fontPx}px ${TELUGU_FONT_STACK}`;
  }

  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const stepPx = fontPx * lineHeight;
  const totalTextH = stepPx * lines.length;
  const firstY = (heightPx - totalTextH) / 2 + stepPx / 2;

  lines.forEach((line, idx) => {
    ctx.fillText(line, widthPx / 2, firstY + idx * stepPx);
  });

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return null;
  return {
    pngBytes: new Uint8Array(await blob.arrayBuffer()),
    widthPx,
    heightPx,
  };
};
