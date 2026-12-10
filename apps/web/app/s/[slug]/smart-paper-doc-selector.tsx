'use client';

import React from 'react';

export function SmartPaperDocSelector({ uploadingCount = 0 }: { uploadingCount?: number }) {
  return (
    <>
      <div className="sf-adjust-hdr">
        <h2 id="smart-paper-title" className="sf-adjust-title">
          Adjust Page Layout
        </h2>
      </div>
      {uploadingCount > 0 && (
        <div role="status" className="sf-upload-inline-note">
          Uploading file to session...
        </div>
      )}
    </>
  );
}
