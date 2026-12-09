import { detectImageMimeType } from './image-inspector.js';

export interface ImagePhysicalDpi {
  dpiX?: number;
  dpiY?: number;
}

const MIN_VALID_DPI = 10;
const MAX_VALID_DPI = 10000;

function readUint16BE(buf: Uint8Array, offset: number): number {
  return (buf[offset]! << 8) | buf[offset + 1]!;
}

function readUint16LE(buf: Uint8Array, offset: number): number {
  return buf[offset]! | (buf[offset + 1]! << 8);
}

function readUint32BE(buf: Uint8Array, offset: number): number {
  return (
    ((buf[offset]! << 24) |
      (buf[offset + 1]! << 16) |
      (buf[offset + 2]! << 8) |
      buf[offset + 3]!) >>>
    0
  );
}

function readUint32LE(buf: Uint8Array, offset: number): number {
  return (
    (buf[offset]! |
      (buf[offset + 1]! << 8) |
      (buf[offset + 2]! << 16) |
      (buf[offset + 3]! << 24)) >>>
    0
  );
}

function validDpi(raw: number): number | undefined {
  if (!Number.isFinite(raw) || raw < MIN_VALID_DPI || raw > MAX_VALID_DPI) return undefined;
  return Math.round(raw * 100) / 100;
}

function parsePngPhys(buf: Uint8Array): ImagePhysicalDpi {
  let offset = 8;
  while (offset + 12 <= buf.length) {
    const len = readUint32BE(buf, offset);
    const type = String.fromCharCode(
      buf[offset + 4]!,
      buf[offset + 5]!,
      buf[offset + 6]!,
      buf[offset + 7]!
    );
    if (type === 'pHYs' && len === 9 && offset + 8 + 9 <= buf.length) {
      const ppuX = readUint32BE(buf, offset + 8);
      const ppuY = readUint32BE(buf, offset + 12);
      const unit = buf[offset + 16];
      if (unit !== 1) return {};
      const dpiX = validDpi(ppuX * 0.0254);
      const dpiY = validDpi(ppuY * 0.0254);
      return dpiX && dpiY ? { dpiX, dpiY } : {};
    }
    if (type === 'IDAT' || type === 'IEND') break;
    offset += 12 + len;
  }
  return {};
}

function parseExifTiffDpi(tiff: Uint8Array): ImagePhysicalDpi {
  if (tiff.length < 14) return {};
  const le = tiff[0] === 0x49 && tiff[1] === 0x49;
  const be = tiff[0] === 0x4d && tiff[1] === 0x4d;
  if (!le && !be) return {};
  const u16 = (off: number) => (le ? readUint16LE(tiff, off) : readUint16BE(tiff, off));
  const u32 = (off: number) => (le ? readUint32LE(tiff, off) : readUint32BE(tiff, off));
  if (u16(2) !== 42) return {};
  const ifdOff = u32(4);
  if (ifdOff + 2 > tiff.length) return {};
  const entries = u16(ifdOff);
  let unit = 2; // EXIF spec default is inches only when unit tag accompanies explicit resolution
  let hasUnitTag = false;
  let resX: number | undefined;
  let resY: number | undefined;

  for (let i = 0; i < entries; i++) {
    const e = ifdOff + 2 + i * 12;
    if (e + 12 > tiff.length) break;
    const tag = u16(e);
    const type = u16(e + 2);
    const count = u32(e + 4);
    if (tag === 0x0128 && count === 1) {
      unit = u16(e + 8);
      hasUnitTag = true;
    } else if ((tag === 0x011a || tag === 0x011b) && type === 5 && count === 1) {
      const valOff = u32(e + 8);
      if (valOff + 8 <= tiff.length) {
        const num = u32(valOff);
        const den = u32(valOff + 4);
        if (den > 0) {
          const val = num / den;
          if (tag === 0x011a) resX = val;
          else resY = val;
        }
      }
    }
  }
  if (!hasUnitTag || (unit !== 2 && unit !== 3) || !resX || !resY) return {};
  const scale = unit === 3 ? 2.54 : 1;
  const dpiX = validDpi(resX * scale);
  const dpiY = validDpi(resY * scale);
  return dpiX && dpiY ? { dpiX, dpiY } : {};
}

function parseJpegDpi(buf: Uint8Array): ImagePhysicalDpi {
  let offset = 2;
  let exifDpi: ImagePhysicalDpi = {};
  while (offset + 4 < buf.length) {
    if (buf[offset] !== 0xff) break;
    const marker = buf[offset + 1]!;
    if (marker === 0xd9 || marker === 0xda) break;
    const len = readUint16BE(buf, offset + 2);
    if (len < 2 || offset + 2 + len > buf.length) break;
    if (marker === 0xe0 && len >= 14) {
      const id = String.fromCharCode(
        buf[offset + 4]!,
        buf[offset + 5]!,
        buf[offset + 6]!,
        buf[offset + 7]!
      );
      if (id === 'JFIF') {
        const units = buf[offset + 11];
        const xDensity = readUint16BE(buf, offset + 12);
        const yDensity = readUint16BE(buf, offset + 14);
        if (units === 1 || units === 2) {
          const scale = units === 2 ? 2.54 : 1;
          const dpiX = validDpi(xDensity * scale);
          const dpiY = validDpi(yDensity * scale);
          if (dpiX && dpiY) return { dpiX, dpiY };
        }
      }
    } else if (marker === 0xe1 && len >= 14) {
      const hdr = String.fromCharCode(
        buf[offset + 4]!,
        buf[offset + 5]!,
        buf[offset + 6]!,
        buf[offset + 7]!
      );
      if (hdr === 'Exif' && buf[offset + 8] === 0 && buf[offset + 9] === 0) {
        exifDpi = parseExifTiffDpi(buf.subarray(offset + 10, offset + 2 + len));
      }
    }
    offset += 2 + len;
  }
  return exifDpi;
}

/**
 * Extracts explicit physical DPI metadata (PNG pHYs unit=1, JPEG JFIF units=1|2, or EXIF Resolution).
 * Returns empty object when physical density is absent or unitless; never fabricates default DPI.
 */
export function extractImagePhysicalDpi(buf: Uint8Array): ImagePhysicalDpi {
  const mime = detectImageMimeType(buf);
  if (mime === 'image/png') return parsePngPhys(buf);
  if (mime === 'image/jpeg') return parseJpegDpi(buf);
  return {};
}
