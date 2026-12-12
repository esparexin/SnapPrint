'use client';

import React from 'react';
import { CustomPaperSizeSummary, DocumentPrintConfig } from '@snapprint/contracts';
import { resolveFormatLabel } from './format-size-label';

interface DocumentPreviewHeaderProps {
  filename: string;
  config: DocumentPrintConfig;
  pageCount?: number;
  hideOrientation?: boolean;
  customPaperSizes?: readonly CustomPaperSizeSummary[];
  onClose: () => void;
}

function formatOrientationLabel(orientation: DocumentPrintConfig['orientation']): string {
  if (orientation === 'landscape') return 'Landscape';
  if (orientation === 'auto') return 'Auto';
  return 'Portrait';
}

export function DocumentPreviewHeader({
  filename,
  config,
  customPaperSizes,
  hideOrientation,
  onClose,
}: DocumentPreviewHeaderProps) {
  return (
    <div
      style={{
        padding: '14px 18px',
        borderBottom: '1px solid #e2e8f0',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '12px',
        flexShrink: 0,
      }}
    >
      <div style={{ minWidth: 0, flex: 1 }}>
        <h3
          id="document-preview-title"
          title={filename}
          style={{
            margin: 0,
            fontSize: '15px',
            fontWeight: 700,
            color: '#0f172a',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          Print Preview: {filename}
        </h3>
        <div
          style={{
            fontSize: '12px',
            color: '#64748b',
            marginTop: '2px',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {`${resolveFormatLabel(config.paperSize, customPaperSizes)}${hideOrientation ? '' : ` · ${formatOrientationLabel(config.orientation)}`} · ${config.colorMode === 'color' ? 'Colour' : 'Black & White'} · ${config.sides === 'double_sided' ? 'Duplex' : 'Single-Sided'}`}
        </div>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="dialog-close-btn"
        style={{ flexShrink: 0 }}
      >
        ✕
      </button>
    </div>
  );
}
