'use client';

import React from 'react';
import { POSTER_TELUGU_CONTENT, PosterLayoutModel, PosterTheme } from '@snapprint/domain';
import { getPosterCardStyles } from '../../src/qr-poster-styles';

interface StudioQrPosterCardProps {
  model: PosterLayoutModel;
  theme: PosterTheme;
  svgMarkup: string;
  mode: 'preview' | 'print';
  previewScale?: number;
}

export function StudioQrPosterCard({
  model,
  theme,
  svgMarkup,
  mode,
  previewScale = 1,
}: StudioQrPosterCardProps) {
  const s = getPosterCardStyles(model, theme, mode, previewScale);

  return (
    <div
      data-poster-mode={mode}
      data-poster-paper={model.paperId}
      data-poster-orientation={model.orientation}
      data-poster-theme={theme.id}
      style={s.card}
    >
      <div style={s.header}>
        <div data-testid="qr-poster-shop-name" style={s.shopName}>
          {model.shopNameLines.map((line, i) => (
            <div key={i}>{line}</div>
          ))}
        </div>
      </div>

      <div style={s.pitch}>
        <div style={s.headline}>{POSTER_TELUGU_CONTENT.headline}</div>
        <div style={s.subheadline}>{POSTER_TELUGU_CONTENT.subheadline}</div>
      </div>

      <div style={s.qrFrame}>
        <div
          className="qr-stand-qr-slot"
          style={s.qrSlot}
          dangerouslySetInnerHTML={{ __html: svgMarkup }}
        />
      </div>

      <div style={s.scanBand}>
        <div style={s.scanLabel}>{POSTER_TELUGU_CONTENT.scanLabel}</div>
        <div style={s.formatsLabel}>{POSTER_TELUGU_CONTENT.supportedFormats}</div>
      </div>

      <div data-testid="qr-poster-footer" style={s.footer}>
        <div style={s.footerBrand}>
          {POSTER_TELUGU_CONTENT.footerBrandPrefix}
          <strong>{POSTER_TELUGU_CONTENT.footerBrandName}</strong>
        </div>
        <div style={s.supportPhone}>{POSTER_TELUGU_CONTENT.supportContact}</div>
      </div>
    </div>
  );
}
