import QRCode from 'qrcode';
import { QR_STAND_BRANDING, QrStandPreset, wrapShopNameLines } from './qr-stand-card';
import { fetchStudio } from './workspace-client';

const PAGE_STYLE_ID = 'qr-stand-page-size-style';

export function resolveQrBaseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL ||
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://snap.palnadu.dev')
  );
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function extractSvgInner(svgMarkup: string): { viewBox: string; inner: string } {
  const viewBoxMatch = svgMarkup.match(/viewBox="([^"]+)"/i);
  const innerMatch = svgMarkup.match(/<svg[^>]*>([\s\S]*?)<\/svg>/i);
  return { viewBox: viewBoxMatch?.[1] || '0 0 41 41', inner: innerMatch?.[1] || svgMarkup };
}

export interface BuildBrandedStandSvgInput {
  preset: QrStandPreset;
  shopName: string;
  qrSvgMarkup: string;
  logoDataUrl?: string | null;
}

export function buildBrandedStandCardSvg({
  preset,
  shopName,
  qrSvgMarkup,
  logoDataUrl,
}: BuildBrandedStandSvgInput): string {
  const { widthMm: w, heightMm: h, qrBoxMm, qrSizeMm, scale: s } = preset;
  const cx = w / 2;
  const logoW = 34 * s;
  const logoH = logoW / QR_STAND_BRANDING.logoAspectRatio;
  const logoY = 6.8 * s;
  const headlineY = logoY + logoH + 6.2 * s;
  const qrBoxX = (w - qrBoxMm) / 2;
  const qrBoxY = headlineY + 3.2 * s;
  const qrX = (w - qrSizeMm) / 2;
  const qrY = qrBoxY + (qrBoxMm - qrSizeMm) / 2;
  const { viewBox, inner } = extractSvgInner(qrSvgMarkup);
  const { lines, fontSizeMm } = wrapShopNameLines(shopName);
  const scaledFont = fontSizeMm * s;
  const lineHeight = scaledFont * 1.24;
  const nameStartY = 89.2 * s - ((lines.length - 1) * lineHeight) / 2;
  const fontStack =
    "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif";

  const logoElement = logoDataUrl
    ? `<image href="${escapeXml(logoDataUrl)}" x="${(cx - logoW / 2).toFixed(2)}" y="${logoY.toFixed(2)}" width="${logoW.toFixed(2)}" height="${logoH.toFixed(2)}" preserveAspectRatio="xMidYMid meet" />`
    : `<text x="${cx}" y="${(logoY + logoH * 0.78).toFixed(2)}" text-anchor="middle" font-family="${fontStack}" font-size="${(5.4 * s).toFixed(2)}" font-weight="800" fill="${QR_STAND_BRANDING.accentColor}">SnapPrint</text>`;

  const shopNameElements = lines
    .map(
      (line, idx) =>
        `<text x="${cx}" y="${(nameStartY + idx * lineHeight).toFixed(2)}" text-anchor="middle" font-family="${fontStack}" font-size="${scaledFont.toFixed(2)}" font-weight="700" fill="${QR_STAND_BRANDING.inkColor}">${escapeXml(line)}</text>`
    )
    .join('');

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}">`,
    `<defs><clipPath id="card-clip"><rect x="0" y="0" width="${w}" height="${h}" rx="${(3 * s).toFixed(2)}" /></clipPath></defs>`,
    `<g clip-path="url(#card-clip)">`,
    `<rect x="0" y="0" width="${w}" height="${h}" fill="#ffffff" />`,
    `<rect x="0" y="0" width="${w}" height="${(2.2 * s).toFixed(2)}" fill="${QR_STAND_BRANDING.accentColor}" />`,
    logoElement,
    `<text x="${cx}" y="${headlineY.toFixed(2)}" text-anchor="middle" font-family="${fontStack}" font-size="${(4.5 * s).toFixed(2)}" font-weight="800" fill="${QR_STAND_BRANDING.inkColor}">${escapeXml(QR_STAND_BRANDING.headline)}</text>`,
    `<rect x="${qrBoxX.toFixed(2)}" y="${qrBoxY.toFixed(2)}" width="${qrBoxMm.toFixed(2)}" height="${qrBoxMm.toFixed(2)}" rx="${(2 * s).toFixed(2)}" fill="#ffffff" stroke="#e2e8f0" stroke-width="0.35" />`,
    `<svg x="${qrX.toFixed(2)}" y="${qrY.toFixed(2)}" width="${qrSizeMm.toFixed(2)}" height="${qrSizeMm.toFixed(2)}" viewBox="${escapeXml(viewBox)}" shape-rendering="crispEdges">${inner}</svg>`,
    shopNameElements,
    `<text x="${cx}" y="${(101.8 * s).toFixed(2)}" text-anchor="middle" font-family="${fontStack}" font-size="${(3.0 * s).toFixed(2)}" font-weight="700" fill="${QR_STAND_BRANDING.accentColor}">${escapeXml(QR_STAND_BRANDING.instruction)}</text>`,
    `<line x1="${(preset.safeMarginMm + 4 * s).toFixed(2)}" y1="${(107.2 * s).toFixed(2)}" x2="${(w - preset.safeMarginMm - 4 * s).toFixed(2)}" y2="${(107.2 * s).toFixed(2)}" stroke="#e2e8f0" stroke-width="0.25" />`,
    `<text x="${cx}" y="${(113.2 * s).toFixed(2)}" text-anchor="middle" font-family="${fontStack}" font-size="${(2.6 * s).toFixed(2)}" font-weight="500" fill="${QR_STAND_BRANDING.mutedColor}">${escapeXml(QR_STAND_BRANDING.footerPrefix)}<tspan font-weight="700" fill="${QR_STAND_BRANDING.inkColor}">${escapeXml(QR_STAND_BRANDING.parentBrand)}</tspan></text>`,
    `</g>`,
    `<rect x="0.175" y="0.175" width="${(w - 0.35).toFixed(3)}" height="${(h - 0.35).toFixed(3)}" rx="${(3 * s).toFixed(2)}" fill="none" stroke="${QR_STAND_BRANDING.borderColor}" stroke-width="0.35" />`,
    `</svg>`,
  ].join('');
}

export async function generateStudioQrArtwork(canonicalUrl: string) {
  const opts = {
    margin: 4,
    errorCorrectionLevel: 'M' as const,
    color: { dark: '#000000', light: '#ffffff' },
  };
  const [svg, png] = await Promise.all([
    QRCode.toString(canonicalUrl, { ...opts, type: 'svg' }),
    QRCode.toDataURL(canonicalUrl, { ...opts, width: 1024 }),
  ]);
  return { svg, png };
}

export async function loadLogoAsDataUrl(
  logoPath: string = QR_STAND_BRANDING.logoPath
): Promise<string | null> {
  if (typeof fetch !== 'function' || typeof FileReader === 'undefined') return null;
  try {
    const res = await fetch(logoPath);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text || !navigator.clipboard?.writeText) return false;
  await navigator.clipboard.writeText(text);
  return true;
}

export function triggerDownload(href: string, filename: string, revokeObjectUrl = false): void {
  const link = Object.assign(document.createElement('a'), { href, download: filename });
  document.body.appendChild(link);
  link.click();
  link.remove();
  if (revokeObjectUrl) URL.revokeObjectURL(href);
}

export function downloadStandaloneQr(content: string, slug: string, ext: 'svg' | 'png'): void {
  const isSvg = ext === 'svg';
  const href = isSvg
    ? URL.createObjectURL(new Blob([content], { type: 'image/svg+xml;charset=utf-8' }))
    : content;
  triggerDownload(href, `${slug}-counter-qr.${ext}`, isSvg);
}

export async function downloadBrandedStandCardSvg(
  preset: QrStandPreset,
  shopName: string,
  slug: string,
  qrSvgMarkup: string
): Promise<void> {
  const logoDataUrl = await loadLogoAsDataUrl();
  const svg = buildBrandedStandCardSvg({ preset, shopName, qrSvgMarkup, logoDataUrl });
  const href = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  triggerDownload(href, `${slug}-stand-card-${preset.widthMm}x${preset.heightMm}mm.svg`, true);
}

export function syncPrintPageStyle(
  enabled: boolean,
  widthMm: number,
  heightMm: number
): () => void {
  if (typeof document === 'undefined') return () => {};
  document.body.classList.toggle('qr-stand-print-ready', enabled);
  let styleEl = document.getElementById(PAGE_STYLE_ID) as HTMLStyleElement | null;
  if (enabled) {
    if (!styleEl) {
      styleEl = Object.assign(document.createElement('style'), { id: PAGE_STYLE_ID });
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = `@media print { @page { size: ${widthMm}mm ${heightMm}mm; margin: 0; } }`;
  } else {
    styleEl?.remove();
  }
  return () => {
    document.body.classList.remove('qr-stand-print-ready');
    document.getElementById(PAGE_STYLE_ID)?.remove();
  };
}

export interface StudioMetaResult {
  slug: string;
  name: string;
  loading: boolean;
  error: string | null;
}

export function loadStudioQrMetadata(
  studio: { id: string; slug?: string; name?: string },
  onUpdate: (next: StudioMetaResult) => void
): () => void {
  let active = true;
  const nextSlug = studio.slug?.trim() || '';
  const nextName = studio.name?.trim() || '';
  if (nextSlug && nextName) {
    onUpdate({ slug: nextSlug, name: nextName, loading: false, error: null });
    return () => {
      active = false;
    };
  }
  if (!studio.id) {
    onUpdate({
      slug: nextSlug,
      name: nextName,
      loading: false,
      error: nextSlug ? null : 'Shop storefront slug is unavailable.',
    });
    return () => {
      active = false;
    };
  }
  onUpdate({ slug: nextSlug, name: nextName, loading: true, error: null });
  fetchStudio(studio.id)
    .then((res) => {
      if (!active) return;
      const slug = res?.studio?.slug?.trim() || nextSlug;
      const name = res?.studio?.name?.trim() || nextName;
      onUpdate({
        slug,
        name,
        loading: false,
        error: slug ? null : 'Shop storefront slug is unavailable.',
      });
    })
    .catch(() => {
      if (!active) return;
      onUpdate({
        slug: nextSlug,
        name: nextName,
        loading: false,
        error: nextSlug ? null : 'Unable to load shop details for QR generation.',
      });
    });
  return () => {
    active = false;
  };
}
