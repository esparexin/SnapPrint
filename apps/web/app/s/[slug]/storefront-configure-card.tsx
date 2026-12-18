'use client';

import React from 'react';
import {
  DocumentPrintConfig,
  StudioPrintRatesContract,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import { DocumentCopiesStepper } from './document-copies-stepper';
import { DocumentOptionsGrid } from './document-options-grid';
import { UploadedDocInfo } from './document-print-workflow-helpers';
import { FileTextIcon, TrashIcon } from './storefront-icons';
import type { DerivedItemState } from './storefront-workflow-state';

interface StorefrontConfigureCardProps {
  doc: UploadedDocInfo;
  config: DocumentPrintConfig;
  itemState: DerivedItemState;
  printRates?: StudioPrintRatesContract;
  capabilities?: StudioPublicCapabilities;
  isRemoving?: boolean;
  onUpdate: (updated: DocumentPrintConfig) => void;
  onEditImage?: () => void;
  onPreviewModal?: () => void;
  onClose?: () => void;
  onRemove: () => void;
}

export function StorefrontConfigureCard({
  doc,
  config,
  itemState,
  printRates,
  capabilities,
  isRemoving = false,
  onUpdate,
  onEditImage,
  onPreviewModal,
  onClose,
  onRemove,
}: StorefrontConfigureCardProps) {
  const isImage = itemState.kind === 'image';
  const isSinglePage = !itemState.isMultiPage;
  const metaText = isImage
    ? itemState.isSmartPaperMember
      ? 'Custom Smart Paper layout'
      : 'Image file'
    : `${doc.pageCount} ${doc.pageCount === 1 ? 'Page' : 'Pages'}`;

  return (
    <div className="sf-doc-card">
      <div className="sf-configure-hdr">
        <div className="sf-configure-top">
          <div className="sf-configure-identity">
            {isImage && doc.previewUrl ? (
              <img src={doc.previewUrl} alt={doc.filename} className="sf-configure-thumb" />
            ) : (
              <div className="sf-configure-pdf-icon" aria-hidden="true">
                <FileTextIcon size={20} />
              </div>
            )}
            <div style={{ minWidth: 0, flex: 1 }}>
              <div className="sf-configure-filename" title={doc.filename}>
                {doc.filename}
              </div>
              <div className="sf-configure-sub">{metaText}</div>
            </div>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={`Close ${doc.filename}`}
              className="dialog-close-btn"
            >
              ✕
            </button>
          )}
        </div>

        <div className="sf-configure-actions">
          {isImage && onEditImage && (
            <button type="button" onClick={onEditImage} className="sf-secondary-btn">
              Edit Image
            </button>
          )}
          {onPreviewModal && (
            <button
              type="button"
              onClick={onPreviewModal}
              className="sf-secondary-btn"
              aria-label={`Quick preview ${doc.filename}`}
            >
              Preview
            </button>
          )}
          <button
            type="button"
            onClick={onRemove}
            disabled={isRemoving}
            aria-label={`Remove ${doc.filename}`}
            title={isRemoving ? 'Removing...' : `Remove ${doc.filename}`}
            className="sf-secondary-btn sf-secondary-btn--danger"
          >
            <TrashIcon size={14} />
            <span>{isRemoving ? 'Removing...' : 'Remove'}</span>
          </button>
        </div>
      </div>

      <DocumentOptionsGrid
        config={config}
        pageCount={doc.pageCount}
        hasReliablePhysicalSize={doc.hasReliablePhysicalSize ?? !isImage}
        printRates={printRates}
        capabilities={capabilities}
        smartPaperActive={itemState.isSmartPaperMember}
        adaptiveMode
        onUpdate={onUpdate}
      />

      <DocumentCopiesStepper
        config={config}
        isSinglePage={isSinglePage}
        pageCount={doc.pageCount}
        hideSinglePageField
        onUpdate={onUpdate}
      />
    </div>
  );
}
