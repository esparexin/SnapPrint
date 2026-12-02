'use client';

import React, { useState } from 'react';
import { UploadLimits } from '@snapprint/contracts';
import { UploadCloudIcon } from './storefront-icons';

interface PhotoDropzoneProps {
  onBrowse: () => void;
  onFilesSelected: (files: File[]) => void;
  disabled?: boolean;
}

export function PhotoDropzone({ onBrowse, onFilesSelected, disabled }: PhotoDropzoneProps) {
  const [isDragging, setIsDragging] = useState(false);

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    if (disabled) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFilesSelected(Array.from(e.dataTransfer.files));
    }
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className={isDragging ? 'sf-dropzone sf-dropzone--dragging' : 'sf-dropzone'}
    >
      <button
        type="button"
        onClick={onBrowse}
        disabled={disabled}
        className="sf-upload-btn"
        style={{
          cursor: disabled ? 'not-allowed' : 'pointer',
          opacity: disabled ? 0.6 : 1,
        }}
      >
        <UploadCloudIcon size={16} />
        {disabled ? `Max ${UploadLimits.maxFilesPerSession} Files Reached` : 'Add PDF or Photos'}
      </button>
    </div>
  );
}
