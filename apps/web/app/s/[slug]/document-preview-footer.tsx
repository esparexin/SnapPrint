'use client';

import React from 'react';
import { DocumentPrintConfig } from '@snapprint/contracts';

interface DocumentPreviewFooterProps {
  config: DocumentPrintConfig;
  onClose: () => void;
  onAdjust?: () => void;
}

export function DocumentPreviewFooter({ config, onClose, onAdjust }: DocumentPreviewFooterProps) {
  return (
    <div
      style={{
        padding: '12px 20px',
        borderTop: '1px solid #e2e8f0',
        backgroundColor: '#ffffff',
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '8px',
        fontSize: '12px',
        color: '#64748b',
      }}
    >
      <span>
        Selected Pages: {config.pageSelection} · Copies: {config.copies}
      </span>
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
        {onAdjust && (
          <button
            type="button"
            onClick={onAdjust}
            style={{
              minHeight: '44px',
              padding: '8px 16px',
              backgroundColor: '#f8fafc',
              color: '#0f172a',
              border: '1px solid #cbd5e1',
              borderRadius: '6px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Adjust
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          style={{
            minHeight: '44px',
            padding: '8px 16px',
            backgroundColor: '#0284c7',
            color: '#ffffff',
            border: 'none',
            borderRadius: '6px',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Close Preview
        </button>
      </div>
    </div>
  );
}
