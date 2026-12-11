import { describe, expect, it } from 'vitest';
import {
  classifyUploadWorkflow,
  isPdfDocument,
  isSupportedPrintDocument,
  isSupportedSmartPaperImage,
  normalizeDeclaredMimeType,
  resolveUploadMimeType,
  UPLOAD_FILE_ACCEPT,
  UPLOAD_IMAGE_ACCEPT,
  validateUploadRequest,
} from './upload-policy.js';

describe('Upload Policy Logic', () => {
  it('allows valid image within size and count limits', () => {
    const result = validateUploadRequest({
      mimeType: 'image/jpeg',
      fileSizeBytes: 5 * 1024 * 1024,
      currentSessionFilesCount: 2,
    });
    expect(result.ok).toBe(true);
  });

  it('allows valid PDF document within size and count limits', () => {
    const result = validateUploadRequest({
      mimeType: 'application/pdf',
      fileSizeBytes: 10 * 1024 * 1024,
      currentSessionFilesCount: 0,
    });
    expect(result.ok).toBe(true);
  });

  it('rejects unsupported mime types', () => {
    const result = validateUploadRequest({
      mimeType: 'application/x-msdownload',
      fileSizeBytes: 1024,
      currentSessionFilesCount: 0,
    });
    expect(result.ok).toBe(false);
    expect(result.error).toContain('Unsupported format');
  });

  it('rejects files exceeding size limit', () => {
    const result = validateUploadRequest({
      mimeType: 'image/png',
      fileSizeBytes: 60 * 1024 * 1024, // 60MB > 50MB
      currentSessionFilesCount: 0,
    });
    expect(result.ok).toBe(false);
    expect(result.error).toContain('exceeds the maximum limit');
  });

  it('rejects upload when session has reached maximum file count', () => {
    const result = validateUploadRequest({
      mimeType: 'image/jpeg',
      fileSizeBytes: 1024,
      currentSessionFilesCount: 50, // max 50
    });
    expect(result.ok).toBe(false);
    expect(result.error).toContain('reached the limit of 50 uploaded files');
  });

  it('normalizes MIME aliases, casing, parameters, and generic binary headers', () => {
    expect(normalizeDeclaredMimeType('image/x-png')).toBe('image/png');
    expect(normalizeDeclaredMimeType('IMAGE/PNG; charset=utf-8')).toBe('image/png');
    expect(normalizeDeclaredMimeType('image/jpg')).toBe('image/jpeg');
    expect(normalizeDeclaredMimeType('image/pjpeg')).toBe('image/jpeg');
    expect(normalizeDeclaredMimeType('application/octet-stream')).toBeNull();
    expect(normalizeDeclaredMimeType('binary/octet-stream')).toBeNull();
    expect(normalizeDeclaredMimeType('')).toBeNull();
  });

  it('resolves allowed upload MIME types from headers or extension fallback', () => {
    expect(resolveUploadMimeType('photo.png', 'image/x-png')).toBe('image/png');
    expect(resolveUploadMimeType('photo.png', 'application/octet-stream')).toBe('image/png');
    expect(resolveUploadMimeType('scan.JPG', '')).toBe('image/jpeg');
    expect(resolveUploadMimeType('form.pdf')).toBe('application/pdf');
    expect(resolveUploadMimeType('script.exe', 'application/octet-stream')).toBeNull();
    expect(resolveUploadMimeType('photo.png', 'application/x-msdownload')).toBeNull();
    expect(UPLOAD_FILE_ACCEPT).toContain('.png');
    expect(UPLOAD_FILE_ACCEPT).toContain('image/png');
    expect(UPLOAD_IMAGE_ACCEPT).not.toContain('.pdf');
    expect(isPdfDocument('book.pdf')).toBe(true);
    expect(isPdfDocument('book.pdf', 'application/octet-stream')).toBe(true);
    expect(isPdfDocument('book.pdf', 'binary/octet-stream')).toBe(true);
    expect(isPdfDocument('scan', 'application/pdf')).toBe(true);
    expect(isPdfDocument('scan', 'application/x-pdf')).toBe(true);
    expect(isPdfDocument('photo.jpg', 'application/octet-stream')).toBe(false);
    expect(classifyUploadWorkflow('book.pdf', 'application/octet-stream')).toBe('document');
    expect(classifyUploadWorkflow('photo.heic', 'image/heic')).toBe('image');
    expect(isSupportedPrintDocument('book.pdf', 'application/octet-stream')).toBe(true);
    expect(isSupportedPrintDocument('photo.png', 'image/png')).toBe(false);
    expect(isSupportedSmartPaperImage('photo.jpg')).toBe(true);
    expect(isSupportedSmartPaperImage('book.pdf')).toBe(false);
    expect(isSupportedSmartPaperImage('book.pdf', 'application/octet-stream')).toBe(false);
  });
});
