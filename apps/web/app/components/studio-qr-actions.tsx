'use client';

import React from 'react';

interface StudioQrActionsProps {
  copied: boolean;
  hasUrl: boolean;
  hasSvg: boolean;
  hasPng: boolean;
  canPrintCard: boolean;
  actionError: string | null;
  printLabel?: string;
  onCopy: () => void;
  onDownloadSvg: () => void;
  onDownloadPng: () => void;
  onDownloadCardSvg: () => void;
  onPrint: () => void;
}

const secondaryBtnStyle = (disabled: boolean): React.CSSProperties => ({
  minHeight: '44px',
  padding: '10px 12px',
  backgroundColor: '#f8fafc',
  border: '1px solid #cbd5e1',
  borderRadius: '6px',
  fontSize: '13px',
  fontWeight: 600,
  cursor: disabled ? 'not-allowed' : 'pointer',
  opacity: disabled ? 0.55 : 1,
  color: '#334155',
});

const primaryBtnStyle = (bg: string, disabled: boolean): React.CSSProperties => ({
  minHeight: '44px',
  padding: '10px 12px',
  backgroundColor: bg,
  color: '#ffffff',
  border: 'none',
  borderRadius: '6px',
  fontSize: '13px',
  fontWeight: 600,
  cursor: disabled ? 'not-allowed' : 'pointer',
  opacity: disabled ? 0.55 : 1,
});

export function StudioQrActions({
  copied,
  hasUrl,
  hasSvg,
  hasPng,
  canPrintCard,
  actionError,
  printLabel = 'Print Stand Card',
  onCopy,
  onDownloadSvg,
  onDownloadPng,
  onDownloadCardSvg,
  onPrint,
}: StudioQrActionsProps) {
  return (
    <>
      {actionError && (
        <div
          role="alert"
          style={{
            marginBottom: '10px',
            padding: '8px 10px',
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            borderRadius: '6px',
            fontSize: '12px',
            color: '#b91c1c',
          }}
        >
          {actionError}
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
          gap: '8px',
          marginBottom: '8px',
        }}
      >
        <button
          type="button"
          onClick={onPrint}
          disabled={!canPrintCard}
          style={primaryBtnStyle('#0f172a', !canPrintCard)}
        >
          {printLabel}
        </button>
        <button
          type="button"
          onClick={onDownloadCardSvg}
          disabled={!canPrintCard}
          style={primaryBtnStyle('#0284c7', !canPrintCard)}
        >
          Download Stand Card SVG
        </button>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
          gap: '8px',
        }}
      >
        <button
          type="button"
          onClick={onCopy}
          disabled={!hasUrl}
          style={secondaryBtnStyle(!hasUrl)}
        >
          {copied ? '✓ Copied!' : 'Copy Studio URL'}
        </button>
        <button
          type="button"
          onClick={onDownloadPng}
          disabled={!hasPng}
          style={secondaryBtnStyle(!hasPng)}
        >
          Download PNG (1024px)
        </button>
        <button
          type="button"
          onClick={onDownloadSvg}
          disabled={!hasSvg}
          style={secondaryBtnStyle(!hasSvg)}
        >
          Download Vector SVG
        </button>
      </div>
    </>
  );
}
