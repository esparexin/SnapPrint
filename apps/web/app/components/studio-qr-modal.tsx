'use client';

import React from 'react';
import { createPortal } from 'react-dom';
import { useDialog } from '../hooks/use-dialog';
import { StudioQrTarget, useStudioQrCard } from '../hooks/use-studio-qr-card';
import { StudioQrActions } from './studio-qr-actions';
import { StudioQrPreviewBox } from './studio-qr-preview-box';
import { StudioQrSizeSelector } from './studio-qr-size-selector';
import { StudioQrStandCard } from './studio-qr-stand-card';

interface StudioQrModalProps {
  studio: StudioQrTarget;
  onClose: () => void;
  inShell?: boolean;
}

export function StudioQrModal({ studio, onClose, inShell = false }: StudioQrModalProps) {
  const qr = useStudioQrCard(studio);
  const { handleBackdropClick, swipeHandlers } = useDialog({
    isOpen: !inShell,
    onClose,
    enableSwipeDown: true,
  });

  const printPortal =
    qr.mounted && qr.canPrintCard && typeof document !== 'undefined'
      ? createPortal(
          <div className="qr-stand-print-sheet" aria-hidden="true">
            <StudioQrStandCard
              preset={qr.preset}
              shopName={qr.resolvedName}
              svgMarkup={qr.svgMarkup}
              mode="print"
            />
          </div>,
          document.body
        )
      : null;

  const content = (
    <>
      <div className="portal-section-header">
        <h2 id="studio-qr-title" className="portal-section-title">
          Permanent Counter QR Code
        </h2>
        {!inShell && (
          <button type="button" onClick={onClose} aria-label="Close" className="dialog-close-btn">
            ✕
          </button>
        )}
      </div>
      <p style={{ fontSize: '0.8125rem', color: '#64748b', margin: '0 0 12px', lineHeight: 1.5 }}>
        Print a compact stand card for your counter or download standalone QR artwork. Every size
        permanently encodes your shop storefront URL.
      </p>
      <StudioQrSizeSelector
        selectedSize={qr.selectedSize}
        onSelectSize={qr.setSelectedSize}
        activePreset={qr.preset}
      />
      <StudioQrPreviewBox
        preset={qr.preset}
        shopName={qr.resolvedName}
        svgMarkup={qr.svgMarkup}
        canonicalUrl={qr.canonicalUrl}
        isLoading={qr.studioLoading}
        unavailableReason={qr.unavailableReason}
      />
      <StudioQrActions
        copied={qr.copied}
        hasUrl={Boolean(qr.canonicalUrl)}
        hasSvg={Boolean(qr.svgMarkup)}
        hasPng={Boolean(qr.pngDataUrl)}
        canPrintCard={qr.canPrintCard}
        actionError={qr.actionError}
        onCopy={qr.handleCopy}
        onDownloadSvg={() => qr.handleDownloadQr('svg')}
        onDownloadPng={() => qr.handleDownloadQr('png')}
        onDownloadCardSvg={qr.handleDownloadCardSvg}
        onPrint={qr.handlePrint}
      />
      {printPortal}
    </>
  );

  if (inShell) {
    return (
      <div className="portal-section-card" style={{ padding: 20 }}>
        {content}
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="studio-qr-title"
      className="dialog-overlay"
      onClick={handleBackdropClick}
    >
      <div
        className="dialog-content"
        style={{ maxWidth: '520px', padding: '24px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div {...swipeHandlers} className="dialog-drag-handle" aria-hidden="true" />
        {content}
      </div>
    </div>
  );
}
