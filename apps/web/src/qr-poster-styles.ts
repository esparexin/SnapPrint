import type { CSSProperties } from 'react';
import { PosterLayoutModel, PosterTheme } from '@snapprint/domain';

export function getPosterCardStyles(
  model: PosterLayoutModel,
  theme: PosterTheme,
  mode: 'preview' | 'print',
  previewScale = 1
) {
  const u = (mm: number) =>
    mode === 'print' ? `${mm.toFixed(3)}mm` : `${(mm * previewScale).toFixed(2)}px`;
  const hairline = mode === 'print' ? '0.35mm' : '1px';
  const teluguFont =
    "'Noto Sans Telugu', 'Nirmala UI', 'Kohinoor Telugu', 'Gautami', var(--font-family), sans-serif";

  const card: CSSProperties = {
    width: u(model.sheetWidthMm),
    height: u(model.sheetHeightMm),
    backgroundColor: theme.canvasBg,
    border: `${hairline} solid ${theme.borderColor}`,
    borderRadius: u(model.borderRadiusMm),
    overflow: 'hidden',
    boxSizing: 'border-box',
    position: 'relative',
    fontFamily: teluguFont,
    boxShadow: mode === 'preview' ? '0 8px 24px rgba(15, 23, 42, 0.1)' : 'none',
    flexShrink: 0,
  };

  const header: CSSProperties = {
    position: 'absolute',
    left: 0,
    top: 0,
    width: u(model.headerRect.widthMm),
    height: u(model.headerRect.heightMm),
    backgroundColor: theme.headerBg,
    color: theme.headerText,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    padding: `0 ${u(model.paddingMm)}`,
    boxSizing: 'border-box',
    textAlign: 'center',
  };

  const shopName: CSSProperties = {
    fontSize: u(model.shopNameFontMm),
    fontWeight: 800,
    lineHeight: 1.18,
    letterSpacing: '-0.015em',
    wordBreak: 'break-word',
    maxWidth: '100%',
  };

  const pitch: CSSProperties = {
    position: 'absolute',
    left: u(model.pitchRect.xMm),
    top: u(model.pitchRect.yMm),
    width: u(model.pitchRect.widthMm),
    height: u(model.pitchRect.heightMm),
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    textAlign: 'center',
    gap: u(Math.max(0.6, model.headlineFontMm * 0.18)),
  };

  const headline: CSSProperties = {
    fontSize: u(model.headlineFontMm),
    fontWeight: 800,
    lineHeight: 1.2,
    color: theme.scanAccent,
  };

  const subheadline: CSSProperties = {
    fontSize: u(model.subheadlineFontMm),
    fontWeight: 600,
    lineHeight: 1.25,
    color: theme.scanText,
  };

  const qrFrame: CSSProperties = {
    position: 'absolute',
    left: u(model.qrBoxRect.xMm),
    top: u(model.qrBoxRect.yMm),
    width: u(model.qrBoxRect.widthMm),
    height: u(model.qrBoxRect.heightMm),
    backgroundColor: theme.qrBg,
    border: `${hairline} solid ${theme.borderColor}`,
    borderRadius: u(Math.max(1, model.borderRadiusMm * 0.85)),
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxSizing: 'border-box',
  };

  const qrSlot: CSSProperties = {
    width: u(model.qrSizeMm),
    height: u(model.qrSizeMm),
    lineHeight: 0,
  };

  const scanBand: CSSProperties = {
    position: 'absolute',
    left: u(model.scanRect.xMm),
    top: u(model.scanRect.yMm),
    width: u(model.scanRect.widthMm),
    height: u(model.scanRect.heightMm),
    backgroundColor: theme.scanBg,
    border: `${hairline} solid ${theme.scanBorder}`,
    borderRadius: u(Math.max(1, model.borderRadiusMm * 0.75)),
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    textAlign: 'center',
    gap: u(Math.max(0.5, model.scanFontMm * 0.16)),
    padding: `0 ${u(Math.max(1, model.paddingMm * 0.5))}`,
    boxSizing: 'border-box',
  };

  const scanLabel: CSSProperties = {
    fontSize: u(model.scanFontMm),
    fontWeight: 800,
    lineHeight: 1.2,
    color: theme.scanAccent,
  };

  const formatsLabel: CSSProperties = {
    fontSize: u(model.formatsFontMm),
    fontWeight: 600,
    lineHeight: 1.2,
    color: theme.scanText,
  };

  const footer: CSSProperties = {
    position: 'absolute',
    left: 0,
    top: u(model.footerRect.yMm),
    width: u(model.footerRect.widthMm),
    height: u(model.footerRect.heightMm),
    backgroundColor: theme.footerBg,
    color: theme.footerText,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    textAlign: 'center',
    gap: u(Math.max(0.4, model.footerBrandFontMm * 0.16)),
    padding: `0 ${u(model.paddingMm)}`,
    boxSizing: 'border-box',
  };

  const footerBrand: CSSProperties = {
    fontSize: u(model.footerBrandFontMm),
    fontWeight: 700,
    lineHeight: 1.2,
  };

  const supportPhone: CSSProperties = {
    fontSize: u(model.supportFontMm),
    fontWeight: 600,
    color: theme.footerMuted,
    lineHeight: 1.2,
  };

  return {
    card,
    header,
    shopName,
    pitch,
    headline,
    subheadline,
    qrFrame,
    qrSlot,
    scanBand,
    scanLabel,
    formatsLabel,
    footer,
    footerBrand,
    supportPhone,
  };
}

export const posterControlStyles = {
  select: {
    width: '100%',
    minHeight: '44px',
    padding: '8px 10px',
    borderRadius: '8px',
    border: '1px solid #cbd5e1',
    backgroundColor: '#ffffff',
    color: '#0f172a',
    fontSize: '16px',
    boxSizing: 'border-box',
  } satisfies CSSProperties,
  label: {
    display: 'block',
    fontSize: '12px',
    fontWeight: 600,
    color: '#334155',
    marginBottom: '4px',
  } satisfies CSSProperties,
  notice: (kind: 'error' | 'warning'): CSSProperties => ({
    marginBottom: '10px',
    padding: '8px 10px',
    backgroundColor: kind === 'error' ? '#fef2f2' : '#fffbeb',
    border: `1px solid ${kind === 'error' ? '#fecaca' : '#fde68a'}`,
    borderRadius: '6px',
    fontSize: '12px',
    color: kind === 'error' ? '#b91c1c' : '#92400e',
  }),
  orientationBtn: (selected: boolean, disabled: boolean): CSSProperties => ({
    minHeight: '44px',
    padding: '8px 10px',
    borderRadius: '8px',
    border: selected ? '2px solid #0284c7' : '1px solid #cbd5e1',
    backgroundColor: selected ? '#f0f9ff' : '#ffffff',
    color: selected ? '#0369a1' : '#334155',
    fontSize: '13px',
    fontWeight: selected ? 700 : 600,
    cursor: disabled ? 'not-allowed' : 'pointer',
    opacity: disabled ? 0.5 : 1,
  }),
};
