'use client';

import React from 'react';
import { PosterThemeId } from '@snapprint/contracts';
import { POSTER_THEMES } from '@snapprint/domain';
import { posterControlStyles } from '../../src/qr-poster-control-styles';

interface StudioQrThemeSelectorProps {
  themeId: PosterThemeId;
  onThemeChange: (themeId: PosterThemeId) => void;
}

export function StudioQrThemeSelector({ themeId, onThemeChange }: StudioQrThemeSelectorProps) {
  return (
    <div>
      <div style={posterControlStyles.label}>Colour Theme</div>
      <div
        role="radiogroup"
        aria-label="Poster colour theme"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(128px, 1fr))',
          gap: '6px',
        }}
      >
        {POSTER_THEMES.map((theme) => {
          const selected = theme.id === themeId;
          return (
            <button
              key={theme.id}
              type="button"
              role="radio"
              aria-checked={selected}
              data-poster-theme-option={theme.id}
              onClick={() => onThemeChange(theme.id)}
              style={{
                minHeight: '44px',
                padding: '6px 10px',
                borderRadius: '8px',
                border: selected ? `2px solid ${theme.swatchColor}` : '1px solid #cbd5e1',
                backgroundColor: selected ? '#f8fafc' : '#ffffff',
                color: '#0f172a',
                fontSize: '12.5px',
                fontWeight: selected ? 700 : 500,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                textAlign: 'left',
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  width: '14px',
                  height: '14px',
                  borderRadius: '999px',
                  backgroundColor: theme.swatchColor,
                  flexShrink: 0,
                }}
              />
              <span>{theme.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
