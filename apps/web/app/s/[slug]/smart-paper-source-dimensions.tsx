'use client';

import React from 'react';
import { DocumentPrintConfig } from '@snapprint/contracts';

interface Props {
  configs: DocumentPrintConfig[];
  dimensions: Record<string, { widthMm: string; heightMm: string }>;
  onChange: (assetId: string, dimension: 'widthMm' | 'heightMm', value: string) => void;
}

export function SmartPaperSourceDimensions({ configs, dimensions, onChange }: Props) {
  const actualSizeConfigs = configs.filter((config) => config.scaling === 'actual_size');
  if (actualSizeConfigs.length === 0) {
    return (
      <p style={{ margin: '8px 0', color: '#64748b', fontSize: 13 }}>
        Full pages will fit the selected paper.
      </p>
    );
  }
  return (
    <div>
      {actualSizeConfigs.map((config, index) => (
        <fieldset key={config.assetId} style={{ border: 0, padding: 0, margin: '8px 0' }}>
          <legend>Source document {index + 1} dimensions (mm)</legend>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {(['widthMm', 'heightMm'] as const).map((dimension) => (
              <label key={dimension} htmlFor={`smart-paper-${dimension}-${index}`}>
                {dimension === 'widthMm' ? 'Width' : 'Height'}
                <input
                  id={`smart-paper-${dimension}-${index}`}
                  type="number"
                  inputMode="decimal"
                  min="0.1"
                  step="0.1"
                  value={dimensions[config.assetId]?.[dimension] ?? ''}
                  onChange={(event) => onChange(config.assetId, dimension, event.target.value)}
                  style={{ width: '100%', minHeight: 44, fontSize: 16 }}
                />
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
