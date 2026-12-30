'use client';

import React from 'react';
import {
  CustomPaperUnit,
  POSTER_PAPER_CATALOGUE,
  POSTER_PAPER_CATEGORIES_ORDER,
  POSTER_PAPER_CATEGORY_LABELS,
  PosterOrientation,
  PosterSheetTarget,
  PosterThemeId,
} from '@snapprint/contracts';
import { PosterLayoutModel } from '@snapprint/domain';
import { posterControlStyles } from '../../src/qr-poster-control-styles';
import { StudioQrCustomSizeFields } from './studio-qr-custom-size-fields';
import { StudioQrThemeSelector } from './studio-qr-theme-selector';

interface StudioQrPosterControlsProps {
  paperId: string;
  orientation: PosterOrientation;
  themeId: PosterThemeId;
  sheetTarget: PosterSheetTarget;
  sheetOptions: Array<{ target: PosterSheetTarget; label: string; countPerSheet: number }>;
  customWidth: string;
  customHeight: string;
  customUnit: CustomPaperUnit;
  model: PosterLayoutModel;
  onPaperIdChange: (paperId: string) => void;
  onOrientationChange: (orientation: PosterOrientation) => void;
  onThemeChange: (themeId: PosterThemeId) => void;
  onSheetTargetChange: (target: PosterSheetTarget) => void;
  onCustomWidthChange: (val: string) => void;
  onCustomHeightChange: (val: string) => void;
  onCustomUnitChange: (unit: CustomPaperUnit) => void;
}

export function StudioQrPosterControls(p: StudioQrPosterControlsProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '14px' }}>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
          gap: '10px',
        }}
      >
        <div>
          <label htmlFor="qr-poster-paper-size" style={posterControlStyles.label}>
            Paper Size
          </label>
          <select
            id="qr-poster-paper-size"
            value={p.paperId}
            onChange={(e) => p.onPaperIdChange(e.target.value)}
            className="sp-control sp-select"
            style={posterControlStyles.select}
          >
            {POSTER_PAPER_CATEGORIES_ORDER.map((category) => (
              <optgroup key={category} label={POSTER_PAPER_CATEGORY_LABELS[category]}>
                {POSTER_PAPER_CATALOGUE.filter((item) => item.category === category).map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({item.widthMm} × {item.heightMm} mm)
                  </option>
                ))}
              </optgroup>
            ))}
            <optgroup label={POSTER_PAPER_CATEGORY_LABELS.custom}>
              <option value="custom">Custom Dimensions</option>
            </optgroup>
          </select>
        </div>

        <div>
          <div style={posterControlStyles.label}>Orientation</div>
          <div
            role="radiogroup"
            aria-label="Poster orientation"
            style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}
          >
            {(['portrait', 'landscape'] as const).map((dir) => {
              const selected = p.orientation === dir;
              const disabled = p.model.isSquare && dir === 'landscape';
              return (
                <button
                  key={dir}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={disabled}
                  onClick={() => p.onOrientationChange(dir)}
                  style={posterControlStyles.orientationBtn(selected, disabled)}
                >
                  {dir === 'portrait' ? 'Portrait' : 'Landscape'}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {p.paperId === 'custom' && (
        <StudioQrCustomSizeFields
          widthInput={p.customWidth}
          heightInput={p.customHeight}
          unit={p.customUnit}
          onWidthChange={p.onCustomWidthChange}
          onHeightChange={p.onCustomHeightChange}
          onUnitChange={p.onCustomUnitChange}
        />
      )}

      <StudioQrThemeSelector themeId={p.themeId} onThemeChange={p.onThemeChange} />

      {p.sheetOptions.length > 1 && (
        <div>
          <label htmlFor="qr-poster-sheet-target" style={posterControlStyles.label}>
            Sheet Print Layout
          </label>
          <select
            id="qr-poster-sheet-target"
            value={p.sheetTarget}
            onChange={(e) => p.onSheetTargetChange(e.target.value as PosterSheetTarget)}
            className="sp-control sp-select"
            style={posterControlStyles.select}
          >
            {p.sheetOptions.map((opt) => (
              <option key={opt.target} value={opt.target}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
