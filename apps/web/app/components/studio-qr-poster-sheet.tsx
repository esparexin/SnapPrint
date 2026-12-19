'use client';

import React from 'react';
import { PosterLayoutModel, PosterSheetTilingPlan, PosterTheme } from '@snapprint/domain';
import { StudioQrPosterCard } from './studio-qr-poster-card';

interface StudioQrPosterSheetProps {
  model: PosterLayoutModel;
  tiling: PosterSheetTilingPlan;
  theme: PosterTheme;
  svgMarkup: string;
  mode: 'preview' | 'print';
  previewScale?: number;
}

export function StudioQrPosterSheet({
  model,
  tiling,
  theme,
  svgMarkup,
  mode,
  previewScale = 1,
}: StudioQrPosterSheetProps) {
  if (tiling.target === 'single' || tiling.countPerSheet <= 1) {
    return (
      <StudioQrPosterCard
        model={model}
        theme={theme}
        svgMarkup={svgMarkup}
        mode={mode}
        previewScale={previewScale}
      />
    );
  }

  const u = (mm: number) =>
    mode === 'print' ? `${mm.toFixed(3)}mm` : `${(mm * previewScale).toFixed(2)}px`;
  const cutGuide = mode === 'print' ? '0.2mm dashed #94a3b8' : '1px dashed #cbd5e1';

  return (
    <div
      data-poster-sheet-target={tiling.target}
      data-poster-tile-count={tiling.countPerSheet}
      style={{
        position: 'relative',
        width: u(tiling.sheetWidthMm),
        height: u(tiling.sheetHeightMm),
        backgroundColor: '#ffffff',
        boxShadow: mode === 'preview' ? '0 8px 24px rgba(15, 23, 42, 0.1)' : 'none',
        overflow: 'hidden',
        flexShrink: 0,
      }}
    >
      {tiling.tiles.map((tile) => (
        <div
          key={tile.index}
          style={{
            position: 'absolute',
            left: u(tile.xMm),
            top: u(tile.yMm),
            width: u(tile.widthMm),
            height: u(tile.heightMm),
            outline: cutGuide,
          }}
        >
          <StudioQrPosterCard
            model={model}
            theme={theme}
            svgMarkup={svgMarkup}
            mode={mode}
            previewScale={previewScale}
          />
        </div>
      ))}
    </div>
  );
}
