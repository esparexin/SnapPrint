'use client';

import React from 'react';
import { PosterLayoutModel, PosterSheetTilingPlan, PosterTheme } from '@snapprint/domain';
import { posterControlStyles } from '../../src/qr-poster-control-styles';
import { StudioQrPosterSheet } from './studio-qr-poster-sheet';

interface StudioQrPosterPreviewProps {
  model: PosterLayoutModel;
  tiling: PosterSheetTilingPlan;
  theme: PosterTheme;
  svgMarkup: string;
  canonicalUrl: string;
  isLoading: boolean;
  unavailableReason: string | null;
}

const PREVIEW_MAX_WIDTH_PX = 290;
const PREVIEW_MAX_HEIGHT_PX = 340;

export function StudioQrPosterPreview({
  model,
  tiling,
  theme,
  svgMarkup,
  canonicalUrl,
  isLoading,
  unavailableReason,
}: StudioQrPosterPreviewProps) {
  const showPoster = Boolean(
    svgMarkup && canonicalUrl && model.shopNameLines.length > 0 && model.isValid
  );
  const previewScale = Math.min(
    PREVIEW_MAX_WIDTH_PX / Math.max(1, tiling.sheetWidthMm),
    PREVIEW_MAX_HEIGHT_PX / Math.max(1, tiling.sheetHeightMm)
  );

  return (
    <>
      <div
        data-testid="qr-poster-dimensions-summary"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          gap: '6px',
          fontSize: '12px',
          color: '#475569',
          padding: '6px 10px',
          backgroundColor: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: '6px',
          marginBottom: '10px',
        }}
      >
        <span>
          Poster:{' '}
          <strong style={{ color: '#0f172a' }}>
            {Math.round(model.sheetWidthMm * 10) / 10} × {Math.round(model.sheetHeightMm * 10) / 10}{' '}
            mm
          </strong>{' '}
          ({model.orientation === 'landscape' ? 'Landscape' : 'Portrait'})
        </span>
        <span>
          QR size:{' '}
          <strong style={{ color: '#0f172a' }}>
            {Math.round(model.qrSizeMm)} × {Math.round(model.qrSizeMm)} mm
          </strong>
        </span>
      </div>

      {model.errors.map((err, i) => (
        <div key={i} role="alert" style={posterControlStyles.notice('error')}>
          {err}
        </div>
      ))}

      {model.warnings.map((warn, i) => (
        <div key={i} role="status" style={posterControlStyles.notice('warning')}>
          {warn}
        </div>
      ))}

      <div
        style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          backgroundColor: '#f1f5f9',
          padding: '14px 12px',
          borderRadius: '10px',
          marginBottom: '12px',
          border: '1px solid #e2e8f0',
          minHeight: '220px',
        }}
      >
        {showPoster ? (
          <StudioQrPosterSheet
            model={model}
            tiling={tiling}
            theme={theme}
            svgMarkup={svgMarkup}
            mode="preview"
            previewScale={previewScale}
          />
        ) : (
          <div
            role="status"
            style={{
              maxWidth: '260px',
              textAlign: 'center',
              padding: '16px',
              fontSize: '13px',
              lineHeight: 1.5,
              color: unavailableReason || model.errors.length > 0 ? '#b91c1c' : '#64748b',
            }}
          >
            {model.errors[0] ||
              unavailableReason ||
              (isLoading ? 'Generating QR poster...' : 'Generating QR poster...')}
          </div>
        )}
      </div>

      <div
        style={{
          marginBottom: '14px',
          padding: '10px 12px',
          backgroundColor: '#f1f5f9',
          borderRadius: '6px',
          fontSize: '12px',
        }}
      >
        <div style={{ color: '#64748b', marginBottom: '4px' }}>Shop Storefront URL:</div>
        <div style={{ fontWeight: 600, color: '#0f172a', wordBreak: 'break-all' }}>
          {canonicalUrl || 'Unavailable'}
        </div>
      </div>
    </>
  );
}
