'use client';

import React from 'react';
import { DocumentPrintConfig } from '@snapprint/contracts';

interface DocumentPreviewFooterProps {
  config: DocumentPrintConfig;
  pageCount?: number;
  onAdjust?: () => void;
}

export function DocumentPreviewFooter({ config, pageCount, onAdjust }: DocumentPreviewFooterProps) {
  const isSinglePage = pageCount === 1;
  return (
    <div className="sf-preview-footer">
      <span>
        {isSinglePage ? 'Pages: 1' : `Selected Pages: ${config.pageSelection}`} · Copies:{' '}
        {config.copies}
      </span>
      {onAdjust && (
        <button type="button" onClick={onAdjust} className="sf-adjust-btn">
          Adjust
        </button>
      )}
    </div>
  );
}
