'use client';

import React from 'react';
import { DocumentPrintConfig } from '@snapprint/contracts';

interface DocumentPreviewFooterProps {
  config: DocumentPrintConfig;
  pageCount?: number;
}

export function DocumentPreviewFooter({ config, pageCount }: DocumentPreviewFooterProps) {
  const isSinglePage = pageCount === 1;
  return (
    <div className="sf-preview-footer">
      <span>
        {isSinglePage ? 'Pages: 1' : `Selected Pages: ${config.pageSelection}`} · Copies:{' '}
        {config.copies}
      </span>
    </div>
  );
}
