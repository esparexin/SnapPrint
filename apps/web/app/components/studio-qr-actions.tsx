'use client';

import React from 'react';
import { posterControlStyles } from '../../src/qr-poster-control-styles';

interface StudioQrActionsProps {
  copied: boolean;
  hasUrl: boolean;
  hasSvg: boolean;
  hasPng: boolean;
  canPrintCard: boolean;
  actionError: string | null;
  printLabel?: string;
  pdfDownloading?: boolean;
  onDownloadPdf?: () => void;
  onCopy: () => void;
  onDownloadSvg: () => void;
  onDownloadPng: () => void;
  onDownloadCardSvg: () => void;
  onPrint: () => void;
}

const primaryGrid: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
  gap: '8px',
  marginBottom: '8px',
};

const secondaryGrid: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
  gap: '8px',
};

export function StudioQrActions(p: StudioQrActionsProps) {
  const { actionPrimaryBtn, actionSecondaryBtn, notice } = posterControlStyles;
  const printLabel = p.printLabel ?? 'Print Stand Card';

  return (
    <>
      {p.actionError && (
        <div role="alert" style={notice('error')}>
          {p.actionError}
        </div>
      )}

      <div style={primaryGrid}>
        <button
          type="button"
          onClick={p.onPrint}
          disabled={!p.canPrintCard}
          style={actionPrimaryBtn('#0f172a', !p.canPrintCard)}
        >
          {printLabel}
        </button>
        {p.onDownloadPdf ? (
          <button
            type="button"
            onClick={p.onDownloadPdf}
            disabled={!p.canPrintCard || p.pdfDownloading}
            style={actionPrimaryBtn('#0284c7', !p.canPrintCard || Boolean(p.pdfDownloading))}
          >
            {p.pdfDownloading ? 'Generating PDF...' : 'Download PDF'}
          </button>
        ) : (
          <button
            type="button"
            onClick={p.onDownloadCardSvg}
            disabled={!p.canPrintCard}
            style={actionPrimaryBtn('#0284c7', !p.canPrintCard)}
          >
            Download Stand Card SVG
          </button>
        )}
      </div>

      <div style={secondaryGrid}>
        <button
          type="button"
          onClick={p.onCopy}
          disabled={!p.hasUrl}
          style={actionSecondaryBtn(!p.hasUrl)}
        >
          {p.copied ? '✓ Copied!' : 'Copy Studio URL'}
        </button>
        <button
          type="button"
          onClick={p.onDownloadPng}
          disabled={!p.hasPng}
          style={actionSecondaryBtn(!p.hasPng)}
        >
          Download PNG (1024px)
        </button>
        <button
          type="button"
          onClick={p.onDownloadSvg}
          disabled={!p.hasSvg}
          style={actionSecondaryBtn(!p.hasSvg)}
        >
          Download Vector SVG
        </button>
        {p.onDownloadPdf && (
          <button
            type="button"
            onClick={p.onDownloadCardSvg}
            disabled={!p.canPrintCard}
            style={actionSecondaryBtn(!p.canPrintCard)}
          >
            Download Stand Card SVG
          </button>
        )}
      </div>
    </>
  );
}
