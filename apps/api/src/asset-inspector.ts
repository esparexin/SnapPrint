import { PDFDocument } from 'pdf-lib';
import { AllowedMimeType } from '@snapprint/contracts';
import {
  computeImagePhysicalMm,
  detectImageMimeType,
  extractImageDimensions,
  extractImagePhysicalDpi,
  inspectPdf,
  isPdfBuffer,
  normalizeDeclaredMimeType,
} from '@snapprint/domain';

export interface FileInspectionSuccess {
  ok: true;
  mimeType: AllowedMimeType;
  widthPx?: number;
  heightPx?: number;
  dpiX?: number;
  dpiY?: number;
  hasReliablePhysicalSize?: boolean;
  physicalWidthMm?: number;
  physicalHeightMm?: number;
  pageCount?: number;
}

export interface FileInspectionFailure {
  ok: false;
  statusCode: number;
  code: string;
  message: string;
}

export type FileInspectionResult = FileInspectionSuccess | FileInspectionFailure;

export function inspectUploadedFile(
  buffer: Buffer,
  declaredMimeType?: string
): FileInspectionResult {
  let detectedMime: AllowedMimeType | null = null;
  let dims: { widthPx?: number; heightPx?: number } = {};
  let dpi: { dpiX?: number; dpiY?: number } = {};
  let physical: { widthMm: number; heightMm: number } | undefined;
  let hasReliablePhysicalSize = false;
  let pageCount: number | undefined;

  if (isPdfBuffer(buffer)) {
    const pdfInspection = inspectPdf(buffer);
    if (pdfInspection.error) {
      return {
        ok: false,
        statusCode: 400,
        code: 'INVALID_PDF',
        message: pdfInspection.error,
      };
    }
    detectedMime = 'application/pdf';
    pageCount = pdfInspection.pageCount;
  } else {
    detectedMime = detectImageMimeType(buffer);
    if (detectedMime) {
      dims = extractImageDimensions(buffer);
      dpi = extractImagePhysicalDpi(buffer);
      physical = computeImagePhysicalMm(dims.widthPx, dims.heightPx, dpi.dpiX, dpi.dpiY);
      hasReliablePhysicalSize = Boolean(physical);
      pageCount = 1;
    }
  }

  if (!detectedMime) {
    return {
      ok: false,
      statusCode: 400,
      code: 'INVALID_FILE_SIGNATURE',
      message: 'File content does not match any supported format (PDF, JPEG, PNG, WebP).',
    };
  }

  const normalizedDeclared = normalizeDeclaredMimeType(declaredMimeType);
  if (normalizedDeclared && normalizedDeclared !== detectedMime) {
    return {
      ok: false,
      statusCode: 400,
      code: 'SPOOFED_MIME_TYPE',
      message: `Declared MIME type '${declaredMimeType}' does not match detected format '${detectedMime}'.`,
    };
  }

  return {
    ok: true,
    mimeType: detectedMime,
    widthPx: dims.widthPx,
    heightPx: dims.heightPx,
    ...(dpi.dpiX && dpi.dpiY ? { dpiX: dpi.dpiX, dpiY: dpi.dpiY } : {}),
    hasReliablePhysicalSize,
    ...(physical ? { physicalWidthMm: physical.widthMm, physicalHeightMm: physical.heightMm } : {}),
    pageCount,
  };
}

export async function inspectUploadedFileWithPhysicalMeta(
  buffer: Buffer,
  declaredMimeType?: string
): Promise<FileInspectionResult> {
  const base = inspectUploadedFile(buffer, declaredMimeType);
  if (!base.ok || base.mimeType !== 'application/pdf') return base;
  try {
    const pdf = await PDFDocument.load(buffer, { ignoreEncryption: true });
    let maxW = 0;
    let maxH = 0;
    for (const p of pdf.getPages()) {
      const box = p.getCropBox() || p.getMediaBox();
      const angle = ((p.getRotation().angle % 360) + 360) % 360;
      const wPts = angle === 90 || angle === 270 ? box.height : box.width;
      const hPts = angle === 90 || angle === 270 ? box.width : box.height;
      maxW = Math.max(maxW, (wPts * 25.4) / 72);
      maxH = Math.max(maxH, (hPts * 25.4) / 72);
    }
    if (maxW > 0 && maxH > 0) {
      return {
        ...base,
        pageCount: pdf.getPageCount() || base.pageCount,
        hasReliablePhysicalSize: true,
        physicalWidthMm: Math.round(maxW * 100) / 100,
        physicalHeightMm: Math.round(maxH * 100) / 100,
      };
    }
  } catch {
    // Preserve valid base PDF inspection when page boxes are unavailable
  }
  return base;
}
