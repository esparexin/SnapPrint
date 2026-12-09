'use client';

import React from 'react';

interface Props {
  activePageNumber: number;
  totalPages: number;
  onRequestAddDocument?: () => void;
}

export function SmartPaperDocSelector({
  activePageNumber,
  totalPages,
  onRequestAddDocument,
}: Props) {
  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
        marginBottom: 10,
      }}
    >
      <div style={{ fontSize: 13, color: '#334155', fontWeight: 600 }}>
        Printable Pages: {totalPages} · Viewing Page {activePageNumber}
      </div>
      {onRequestAddDocument && (
        <button type="button" onClick={onRequestAddDocument} className="sf-adjust-btn">
          Add Photo / Document
        </button>
      )}
    </div>
  );
}
