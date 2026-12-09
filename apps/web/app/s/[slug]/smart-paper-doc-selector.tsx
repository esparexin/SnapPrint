'use client';

import React from 'react';

interface Props {
  activePageNumber: number;
  totalPages: number;
  onRequestAddDocument?: () => void;
  onClose: () => void;
}

export function SmartPaperDocSelector({
  activePageNumber,
  totalPages,
  onRequestAddDocument,
  onClose,
}: Props) {
  return (
    <>
      <div className="sf-adjust-hdr">
        <h2 id="smart-paper-title" className="sf-adjust-title">
          Adjust Page Layout
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close layout editor"
          className="sf-adjust-icon-btn"
        >
          ✕
        </button>
      </div>
      <div className="sf-adjust-meta-bar">
        <span className="sf-adjust-meta-badge">
          Page {activePageNumber} of {totalPages}
        </span>
        {onRequestAddDocument && (
          <button
            type="button"
            onClick={onRequestAddDocument}
            className="sf-adjust-btn sf-adjust-btn--outline"
          >
            + Add Photo / Document
          </button>
        )}
      </div>
    </>
  );
}
