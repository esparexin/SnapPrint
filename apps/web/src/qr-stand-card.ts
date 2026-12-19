import { PLATFORM_BRANDING, QR_STAND_PAPER_DEFINITIONS } from '@snapprint/contracts';

export type QrStandSizeId = 'small' | 'medium' | 'large';

export interface QrStandPreset {
  id: QrStandSizeId;
  label: string;
  widthMm: number;
  heightMm: number;
  safeMarginMm: number;
  qrBoxMm: number;
  qrSizeMm: number;
  scale: number;
}

const STAND_SPECS: Readonly<
  Record<
    QrStandSizeId,
    {
      defId: string;
      label: string;
      safeMarginMm: number;
      qrBoxMm: number;
      qrSizeMm: number;
      scale: number;
    }
  >
> = {
  small: {
    defId: 'qr_small',
    label: 'Small',
    safeMarginMm: 6,
    qrBoxMm: 54,
    qrSizeMm: 52,
    scale: 1,
  },
  medium: {
    defId: 'qr_medium',
    label: 'Medium',
    safeMarginMm: 7.5,
    qrBoxMm: 67.5,
    qrSizeMm: 65,
    scale: 1.25,
  },
  large: {
    defId: 'qr_large',
    label: 'Large',
    safeMarginMm: 9,
    qrBoxMm: 81,
    qrSizeMm: 78,
    scale: 1.5,
  },
};

export const QR_STAND_PRESETS: readonly QrStandPreset[] = (
  ['small', 'medium', 'large'] as const
).map((id) => {
  const spec = STAND_SPECS[id];
  const def = QR_STAND_PAPER_DEFINITIONS.find((d) => d.id === spec.defId)!;
  return {
    id,
    label: spec.label,
    widthMm: def.widthMm,
    heightMm: def.heightMm,
    safeMarginMm: spec.safeMarginMm,
    qrBoxMm: spec.qrBoxMm,
    qrSizeMm: spec.qrSizeMm,
    scale: spec.scale,
  };
});

export const DEFAULT_QR_STAND_SIZE: QrStandSizeId = 'medium';

export const QR_STAND_BRANDING = {
  logoPath: '/brand/snapprint-email-logo-600px.png',
  logoAspectRatio: 600 / 136,
  headline: 'Scan to Print',
  instruction: 'Scan • Upload • Print',
  footerPrefix: 'Powered by ',
  parentBrand: PLATFORM_BRANDING.parentBrand,
  accentColor: '#0284c7',
  inkColor: '#0f172a',
  mutedColor: '#64748b',
  borderColor: '#cbd5e1',
} as const;

export function getQrStandPreset(sizeId: QrStandSizeId): QrStandPreset {
  return QR_STAND_PRESETS.find((preset) => preset.id === sizeId) ?? QR_STAND_PRESETS[1];
}

export function formatStandDimensions(preset: QrStandPreset): string {
  return `${preset.widthMm} × ${preset.heightMm} mm`;
}

export function wrapShopNameLines(
  shopName: string,
  maxLines = 3
): { lines: string[]; fontSizeMm: number } {
  const normalized = shopName.trim().replace(/\s+/g, ' ');
  if (!normalized) return { lines: [], fontSizeMm: 4.3 };

  const tier =
    normalized.length <= 20
      ? { maxChars: 20, fontSizeMm: 4.3 }
      : normalized.length <= 44
        ? { maxChars: 24, fontSizeMm: 3.6 }
        : { maxChars: 28, fontSizeMm: 3.0 };

  const words = normalized.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= tier.maxChars) {
      current = candidate;
      continue;
    }
    if (current) lines.push(current);
    if (word.length > tier.maxChars) {
      let rest = word;
      while (rest.length > tier.maxChars && lines.length < maxLines) {
        lines.push(`${rest.slice(0, tier.maxChars - 1)}-`);
        rest = rest.slice(tier.maxChars - 1);
      }
      current = rest;
    } else {
      current = word;
    }
    if (lines.length >= maxLines) break;
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  } else if (current && lines.length === maxLines) {
    const last = lines[maxLines - 1];
    lines[maxLines - 1] =
      last.length >= tier.maxChars ? `${last.slice(0, tier.maxChars - 1)}…` : `${last}…`;
  }

  return { lines: lines.slice(0, maxLines), fontSizeMm: tier.fontSizeMm };
}

export function resolveQrUnavailableReason(opts: {
  studioError: string | null;
  qrError: string | null;
  studioLoading: boolean;
  resolvedSlug: string;
  resolvedName: string;
}): string | null {
  if (opts.studioError) return opts.studioError;
  if (opts.qrError) return opts.qrError;
  if (!opts.studioLoading && !opts.resolvedSlug) return 'Shop storefront slug is unavailable.';
  if (!opts.studioLoading && opts.resolvedSlug && !opts.resolvedName) {
    return 'Shop name is unavailable. Update Shop Settings before printing or downloading a branded stand card.';
  }
  return null;
}
