'use client';

import React from 'react';
import { createPortal } from 'react-dom';
import { StudioQrTarget, useStudioQrCard } from '../hooks/use-studio-qr-card';
import { ModalSheetShell } from './modal-sheet-shell';
import { StudioQrActions } from './studio-qr-actions';
import { StudioQrPosterControls } from './studio-qr-poster-controls';
import { StudioQrPosterPreview } from './studio-qr-poster-preview';
import { StudioQrPosterSheet } from './studio-qr-poster-sheet';

interface StudioQrModalProps {
  studio: StudioQrTarget;
  onClose: () => void;
  inShell?: boolean;
}

export function StudioQrModal({ studio, onClose, inShell = false }: StudioQrModalProps) {
  const qr = useStudioQrCard(studio);

  const printPortal =
    qr.mounted && qr.canPrintCard && typeof document !== 'undefined'
      ? createPortal(
          <div className="qr-stand-print-sheet" aria-hidden="true">
            <StudioQrPosterSheet
              model={qr.poster.model}
              tiling={qr.poster.tiling}
              theme={qr.poster.theme}
              svgMarkup={qr.svgMarkup}
              mode="print"
            />
          </div>,
          document.body
        )
      : null;

  return (
    <ModalSheetShell
      isOpen={true}
      onClose={onClose}
      titleId="studio-qr-title"
      title="Shop QR Poster & Code"
      maxWidth="860px"
      inShell={inShell}
      contentStyle={inShell ? { padding: '20px' } : undefined}
    >
      {inShell && (
        <div className="portal-section-header">
          <h2 id="studio-qr-title" className="portal-section-title">
            Shop QR Poster &amp; Code
          </h2>
        </div>
      )}
      <p style={{ fontSize: '0.8125rem', color: '#64748b', margin: '0 0 12px', lineHeight: 1.5 }}>
        Customize and print a Telugu QR poster for your shop or download standalone QR artwork.
        Every poster encodes your permanent shop storefront URL.
      </p>
      <div className="qr-poster-workspace">
        <div className="qr-poster-controls-col">
          <StudioQrPosterControls
            paperId={qr.poster.paperId}
            orientation={qr.poster.orientation}
            themeId={qr.poster.themeId}
            sheetTarget={qr.poster.sheetTarget}
            sheetOptions={qr.poster.sheetOptions}
            customWidth={qr.poster.customWidth}
            customHeight={qr.poster.customHeight}
            customUnit={qr.poster.customUnit}
            model={qr.poster.model}
            onPaperIdChange={qr.poster.setPaperId}
            onOrientationChange={qr.poster.setOrientation}
            onThemeChange={qr.poster.setThemeId}
            onSheetTargetChange={qr.poster.setSheetTarget}
            onCustomWidthChange={qr.poster.setCustomWidth}
            onCustomHeightChange={qr.poster.setCustomHeight}
            onCustomUnitChange={qr.poster.setCustomUnit}
          />
          <StudioQrActions
            copied={qr.copied}
            hasUrl={Boolean(qr.canonicalUrl)}
            hasSvg={Boolean(qr.svgMarkup)}
            hasPng={Boolean(qr.pngDataUrl)}
            canPrintCard={qr.canPrintCard}
            actionError={qr.actionError}
            printLabel="Print Poster"
            pdfDownloading={qr.pdfDownloading}
            onDownloadPdf={qr.handleDownloadPosterPdf}
            onCopy={qr.handleCopy}
            onDownloadSvg={() => qr.handleDownloadQr('svg')}
            onDownloadPng={() => qr.handleDownloadQr('png')}
            onDownloadCardSvg={qr.handleDownloadCardSvg}
            onPrint={qr.handlePrint}
          />
        </div>
        <div className="qr-poster-preview-col">
          <StudioQrPosterPreview
            model={qr.poster.model}
            tiling={qr.poster.tiling}
            theme={qr.poster.theme}
            svgMarkup={qr.svgMarkup}
            canonicalUrl={qr.canonicalUrl}
            isLoading={qr.studioLoading}
            unavailableReason={qr.unavailableReason}
          />
        </div>
      </div>
      {printPortal}
    </ModalSheetShell>
  );
}
