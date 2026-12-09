import type { CSSProperties } from 'react';
import { QR_STAND_BRANDING, QrStandPreset, wrapShopNameLines } from './qr-stand-card';

const PREVIEW_PX_PER_MM = 2.1;

export function getStandCardStyles(
  preset: QrStandPreset,
  mode: 'preview' | 'print',
  shopName: string
) {
  const { widthMm, heightMm, safeMarginMm, qrBoxMm, qrSizeMm, scale } = preset;
  const u = (mm: number) =>
    mode === 'print' ? `${mm}mm` : `${(mm * PREVIEW_PX_PER_MM).toFixed(2)}px`;
  const hairline = mode === 'print' ? '0.35mm' : '1px';
  const logoW = 34 * scale;
  const logoH = logoW / QR_STAND_BRANDING.logoAspectRatio;
  const { lines, fontSizeMm } = wrapShopNameLines(shopName);

  const card: CSSProperties = {
    width: u(widthMm),
    height: u(heightMm),
    maxWidth: mode === 'preview' ? '100%' : undefined,
    aspectRatio: `${widthMm} / ${heightMm}`,
    backgroundColor: '#ffffff',
    border: `${hairline} solid ${QR_STAND_BRANDING.borderColor}`,
    borderRadius: u(3 * scale),
    overflow: 'hidden',
    boxSizing: 'border-box',
    display: 'flex',
    flexDirection: 'column',
    fontFamily: 'var(--font-family)',
    color: QR_STAND_BRANDING.inkColor,
    boxShadow: mode === 'preview' ? '0 8px 24px rgba(15, 23, 42, 0.1)' : 'none',
    flexShrink: 0,
  };

  const accentBar: CSSProperties = {
    height: u(2.2 * scale),
    backgroundColor: QR_STAND_BRANDING.accentColor,
    flexShrink: 0,
  };

  const body: CSSProperties = {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: `${u(safeMarginMm * 0.75)} ${u(safeMarginMm)} ${u(safeMarginMm * 0.7)}`,
    textAlign: 'center',
    minHeight: 0,
  };

  const headerStack: CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: u(2.2 * scale),
  };

  const logo: CSSProperties = {
    width: u(logoW),
    height: u(logoH),
    objectFit: 'contain',
    display: 'block',
  };

  const headline: CSSProperties = {
    fontSize: u(4.5 * scale),
    fontWeight: 800,
    lineHeight: 1.15,
    letterSpacing: '-0.02em',
  };

  const qrFrame: CSSProperties = {
    width: u(qrBoxMm),
    height: u(qrBoxMm),
    padding: u((qrBoxMm - qrSizeMm) / 2),
    borderRadius: u(2 * scale),
    border: `${hairline} solid #e2e8f0`,
    backgroundColor: '#ffffff',
    boxSizing: 'border-box',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  };

  const qrSlot: CSSProperties = { width: u(qrSizeMm), height: u(qrSizeMm), lineHeight: 0 };

  const identityStack: CSSProperties = {
    width: '100%',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: u(1.8 * scale),
  };

  const shopNameStyle: CSSProperties = {
    fontSize: u(fontSizeMm * scale),
    fontWeight: 700,
    lineHeight: 1.22,
    wordBreak: 'break-word',
    maxWidth: '100%',
  };

  const instruction: CSSProperties = {
    fontSize: u(3.0 * scale),
    fontWeight: 700,
    color: QR_STAND_BRANDING.accentColor,
    lineHeight: 1.2,
  };

  const footer: CSSProperties = {
    width: '100%',
    borderTop: `${mode === 'print' ? '0.25mm' : '1px'} solid #e2e8f0`,
    paddingTop: u(2.2 * scale),
    fontSize: u(2.6 * scale),
    fontWeight: 500,
    color: QR_STAND_BRANDING.mutedColor,
    lineHeight: 1.2,
  };

  return {
    lines,
    card,
    accentBar,
    body,
    headerStack,
    logo,
    headline,
    qrFrame,
    qrSlot,
    identityStack,
    shopNameStyle,
    instruction,
    footer,
  };
}
