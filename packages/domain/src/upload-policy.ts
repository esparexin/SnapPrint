import { AllowedMimeType, AllowedMimeTypes, UploadLimits } from '@snapprint/contracts';

const EXTENSION_MIME_MAP: Record<string, AllowedMimeType> = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.heic': 'image/heic',
};

const MIME_ALIAS_MAP: Record<string, AllowedMimeType> = {
  'image/x-png': 'image/png',
  'image/jpg': 'image/jpeg',
  'image/pjpeg': 'image/jpeg',
};

export const UPLOAD_FILE_ACCEPT = `${AllowedMimeTypes.join(',')},.pdf,.jpg,.jpeg,.png,.webp,.heic`;
export const UPLOAD_IMAGE_ACCEPT =
  'image/jpeg,image/png,image/webp,image/heic,.jpg,.jpeg,.png,.webp,.heic';

/** Returns true when a file metadata pair represents a PDF document. */
export function isPdfDocument(filename: string, mimeType?: string | null): boolean {
  if (mimeType) {
    const normalized = normalizeDeclaredMimeType(mimeType);
    return normalized === 'application/pdf' || mimeType.toLowerCase().includes('pdf');
  }
  return filename.toLowerCase().endsWith('.pdf');
}

/** Returns true when a file metadata pair represents a supported image (not a PDF). */
export function isSupportedSmartPaperImage(filename: string, mimeType?: string | null): boolean {
  if (isPdfDocument(filename, mimeType)) return false;
  const resolved = resolveUploadMimeType(filename, mimeType ?? undefined);
  return resolved !== null && resolved !== 'application/pdf';
}

/** Normalizes browser/OS MIME headers and aliases while treating generic binary headers as undeclared. */
export function normalizeDeclaredMimeType(rawMimeType?: string): string | null {
  if (typeof rawMimeType !== 'string' || !rawMimeType) return null;
  const base = rawMimeType.split(';')[0]?.trim().toLowerCase() ?? '';
  if (!base || base === 'application/octet-stream' || base === 'binary/octet-stream') return null;
  return MIME_ALIAS_MAP[base] ?? base;
}

/** Resolves an allowed upload MIME type from normalized header or filename extension fallback. */
export function resolveUploadMimeType(
  filename: string,
  rawMimeType?: string
): AllowedMimeType | null {
  const normalized = normalizeDeclaredMimeType(rawMimeType);
  if (normalized) {
    return (AllowedMimeTypes as readonly string[]).includes(normalized)
      ? (normalized as AllowedMimeType)
      : null;
  }
  const lower = filename.toLowerCase();
  const dotIdx = lower.lastIndexOf('.');
  const ext = dotIdx >= 0 ? lower.slice(dotIdx) : '';
  return EXTENSION_MIME_MAP[ext] ?? null;
}

export interface UploadValidationInput {
  mimeType: string;
  fileSizeBytes: number;
  currentSessionFilesCount: number;
}

export interface UploadValidationResult {
  ok: boolean;
  error?: string;
}

/**
 * Validates a document/photo upload against strict file type, size, and count limits.
 */
export function validateUploadRequest(input: UploadValidationInput): UploadValidationResult {
  const allowed = (AllowedMimeTypes as readonly string[]).includes(input.mimeType);
  if (!allowed) {
    return {
      ok: false,
      error: `Unsupported format '${input.mimeType}'. Allowed formats: ${AllowedMimeTypes.join(', ')}`,
    };
  }

  if (input.fileSizeBytes <= 0) {
    return {
      ok: false,
      error: 'File size must be greater than 0 bytes',
    };
  }

  if (input.fileSizeBytes > UploadLimits.maxFileSize) {
    const maxMb = Math.round(UploadLimits.maxFileSize / (1024 * 1024));
    return {
      ok: false,
      error: `File size exceeds the maximum limit of ${maxMb}MB`,
    };
  }

  if (input.currentSessionFilesCount >= UploadLimits.maxFilesPerSession) {
    return {
      ok: false,
      error: `Session has reached the limit of ${UploadLimits.maxFilesPerSession} uploaded files`,
    };
  }

  return { ok: true };
}
