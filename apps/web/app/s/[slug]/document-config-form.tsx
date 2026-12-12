'use client';

import React from 'react';
import {
  DocumentPrintConfig,
  StudioPrintRatesContract,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import { isSupportedPrintDocument, isSupportedSmartPaperImage } from '@snapprint/domain';
import { DocumentCopiesStepper } from './document-copies-stepper';
import { DocumentOptionsGrid } from './document-options-grid';
import { ChevronDownIcon, ChevronUpIcon, EyeIcon, TrashIcon } from './storefront-icons';

interface DocumentConfigFormProps {
  config: DocumentPrintConfig;
  filename: string;
  mimeType?: string;
  pageCount: number;
  hasReliablePhysicalSize?: boolean;
  printRates?: StudioPrintRatesContract;
  capabilities?: StudioPublicCapabilities;
  isRemoving?: boolean;
  isExpanded?: boolean;
  smartPaperActive?: boolean;
  onToggleExpand?: () => void;
  onUpdate: (updated: DocumentPrintConfig) => void;
  onPreview: () => void;
  onRemove: () => void;
}

const filenameStyle: React.CSSProperties = {
  fontWeight: 600,
  fontSize: '13px',
  color: '#0f172a',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  minWidth: 0,
};

export function DocumentConfigForm({
  config,
  filename,
  mimeType,
  pageCount,
  hasReliablePhysicalSize,
  printRates,
  capabilities,
  isRemoving = false,
  isExpanded = true,
  smartPaperActive = false,
  onToggleExpand,
  onUpdate,
  onPreview,
  onRemove,
}: DocumentConfigFormProps) {
  const isSinglePage = pageCount === 1;
  const isDoc = isSupportedPrintDocument(filename, mimeType);
  const pageLabel = `${pageCount} ${isSinglePage ? 'Page' : 'Pages'}`;

  return (
    <div className="sf-doc-card">
      <div className={isExpanded ? 'sf-doc-header' : 'sf-doc-header sf-doc-header--collapsed'}>
        <div
          onClick={onToggleExpand}
          style={{
            minWidth: 0,
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            cursor: onToggleExpand ? 'pointer' : 'default',
          }}
        >
          <div title={filename} style={filenameStyle}>
            {filename}
          </div>
          <span className="sf-doc-pages-badge">({pageLabel})</span>
        </div>

        <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
          <button
            type="button"
            onClick={onPreview}
            aria-label={`Preview ${filename}`}
            title={`Preview ${filename}`}
            className="sf-doc-action-btn"
          >
            <EyeIcon size={14} />
            <span className="sr-only">Preview</span>
          </button>
          <button
            type="button"
            onClick={onRemove}
            disabled={isRemoving}
            aria-label={`Delete ${filename}`}
            title={isRemoving ? 'Deleting...' : `Delete ${filename}`}
            className="sf-doc-action-btn sf-doc-action-btn--danger"
            style={{
              opacity: isRemoving ? 0.6 : 1,
              cursor: isRemoving ? 'not-allowed' : 'pointer',
            }}
          >
            <TrashIcon size={14} />
            <span className="sr-only">{isRemoving ? 'Deleting...' : 'Delete'}</span>
          </button>
          {onToggleExpand && (
            <button
              type="button"
              onClick={onToggleExpand}
              aria-expanded={isExpanded}
              aria-label={
                isExpanded
                  ? `Collapse print settings for ${filename}`
                  : `Expand print settings for ${filename}`
              }
              className="sf-doc-action-btn"
            >
              {isExpanded ? <ChevronUpIcon size={14} /> : <ChevronDownIcon size={14} />}
            </button>
          )}
        </div>
      </div>

      {isExpanded && (
        <>
          <DocumentOptionsGrid
            config={config}
            pageCount={pageCount}
            hasReliablePhysicalSize={hasReliablePhysicalSize ?? isDoc}
            printRates={printRates}
            capabilities={capabilities}
            smartPaperActive={smartPaperActive}
            hideOrientation={isSupportedSmartPaperImage(filename, mimeType)}
            onUpdate={onUpdate}
          />
          <DocumentCopiesStepper
            config={config}
            isSinglePage={isSinglePage}
            pageCount={pageCount}
            onUpdate={onUpdate}
          />
        </>
      )}
    </div>
  );
}
