import { CustomPaperSizeSummary, PaperSize } from '@snapprint/contracts';
import { PAPER_DIMENSIONS } from './print-geometry.js';

export const PAPER_SIZE_DISPLAY_NAMES: Record<string, [string, string]> = {
  A4: ['A4 (Standard)', 'A4'],
  A3: ['A3 (Large)', 'A3'],
  A5: ['A5 (Compact)', 'A5'],
  A6: ['A6', 'A6'],
  legal: ['Legal', 'Legal'],
  letter: ['Letter', 'Letter'],
  '4x6': ['4 × 6″ Photo', '4×6″'],
  '5x7': ['5 × 7″ Photo', '5×7″'],
};

export const PAPER_SIZE_SHORT_LABELS: Record<string, string> = {
  A4: 'A4',
  A3: 'A3',
  A5: 'A5',
  A6: 'A6',
  letter: 'Letter',
  legal: 'Legal',
  '4x6': '4×6',
  '5x7': '5×7',
};

/**
 * Resolves a compact paper size label suitable for Admin and Operator picker buttons.
 * Standard sizes map to concise labels (e.g. "Letter", "4×6"); custom sizes resolve via name.
 */
export function resolveCompactPaperSizeLabel(
  size: PaperSize | string,
  customSizes?: readonly CustomPaperSizeSummary[]
): string {
  if (size.startsWith('cps_')) {
    return resolveFormatLabel(size, customSizes);
  }
  return PAPER_SIZE_SHORT_LABELS[size] || resolveFormatLabel(size, customSizes);
}

export function getPaperSizeButtonLabel(
  size: string,
  isSingleSize: boolean,
  customMap?: Map<string, string>
): string {
  return customMap?.get(size) || PAPER_SIZE_DISPLAY_NAMES[size]?.[isSingleSize ? 0 : 1] || size;
}

/**
 * Resolves a paper size string or ID to a human-readable display label.
 * Prefers explicit stored metadata (`paperSizeLabel` or `paperSizeMeta.name`) when provided,
 * then looks up custom paper sizes (`cps_*`) against active custom size summaries.
 * Standard sizes return uppercase format (e.g. "A4", "A3", "LEGAL").
 */
export function resolveFormatLabel(
  size: PaperSize | string,
  customSizes?: readonly CustomPaperSizeSummary[],
  explicitLabelOrMeta?: string | { name?: string | null } | null
): string {
  const explicitName =
    typeof explicitLabelOrMeta === 'string'
      ? explicitLabelOrMeta.trim()
      : explicitLabelOrMeta?.name?.trim();
  if (explicitName) return explicitName;

  if (size.startsWith('cps_')) {
    const match = customSizes?.find((c) => c.id === size);
    if (match) return match.name;
    const raw = size.slice(4).trim();
    if (!raw || /^[0-9a-f]{8,}$/i.test(raw)) return 'Custom Size';
    return raw.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }
  return size.toUpperCase();
}

/**
 * Resolves a studio/context display label without exposing raw internal studio IDs.
 */
export function resolveStudioContextLabel(
  studioId?: string | null,
  studioName?: string | null,
  options?: {
    platformLabel?: string;
    unassignedLabel?: string;
    missingNameLabel?: string;
  }
): string {
  if (studioId === 'platform_scope') {
    return options?.platformLabel ?? 'Platform Administration';
  }
  if (!studioId) {
    return options?.unassignedLabel ?? 'Unassigned';
  }
  const trimmed = studioName?.trim();
  if (trimmed) return trimmed;
  return options?.missingNameLabel ?? 'Unknown Shop';
}

/**
 * Formats dimensions for a standard or custom paper size (e.g. "210 × 297 mm" or "210×297mm").
 */
export function resolvePaperDimensionText(
  size: PaperSize,
  customSizes?: readonly (CustomPaperSizeSummary & {
    width?: number;
    height?: number;
    unit?: string;
  })[],
  spaced = false
): string | undefined {
  const custom = customSizes?.find((c) => c.id === size);
  const sep = spaced ? ' × ' : '×';
  if (
    custom &&
    typeof custom.width === 'number' &&
    typeof custom.height === 'number' &&
    custom.unit
  ) {
    return `${custom.width}${sep}${custom.height}${spaced ? ' ' : ''}${custom.unit}`;
  }
  const dim = PAPER_DIMENSIONS[size];
  return dim ? `${dim.widthMm}${sep}${dim.heightMm}${spaced ? ' ' : ''}mm` : undefined;
}

/**
 * Formats long upload filenames into a compact tab label (max stem chars + extension)
 * while keeping full names accessible via title/aria-label attributes.
 */
export function formatCompactFilename(filename: string, maxStemChars = 6): string {
  const trimmed = filename.trim();
  if (!trimmed) return 'File';
  const dotIdx = trimmed.lastIndexOf('.');
  if (dotIdx > 0 && dotIdx < trimmed.length - 1) {
    const stem = trimmed.slice(0, dotIdx);
    const ext = trimmed.slice(dotIdx);
    return stem.length <= maxStemChars ? trimmed : `${stem.slice(0, maxStemChars)}…${ext}`;
  }
  return trimmed.length <= maxStemChars ? trimmed : `${trimmed.slice(0, maxStemChars)}…`;
}
