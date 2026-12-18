'use client';

import React, { useState } from 'react';
import { UploadLimits } from '@snapprint/contracts';
import {
  DISMISS_FEEDBACK_BTN_STYLE,
  getFeedbackBannerStyle,
  WorkflowFeedback,
} from './document-print-workflow-helpers';
import { UploadCloudIcon } from './storefront-icons';

export function UploadFeedbackBanner({
  feedback,
  onDismiss,
}: {
  feedback: WorkflowFeedback;
  onDismiss?: () => void;
}) {
  return (
    <div
      role={feedback.kind === 'error' ? 'alert' : 'status'}
      aria-live={feedback.kind === 'error' ? 'assertive' : 'polite'}
      style={getFeedbackBannerStyle(feedback.kind)}
    >
      <span style={{ minWidth: 0, flex: 1, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
        {feedback.message}
      </span>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss status message"
          style={DISMISS_FEEDBACK_BTN_STYLE}
        >
          ✕
        </button>
      )}
    </div>
  );
}

interface PhotoDropzoneProps {
  onBrowse: () => void;
  onFilesSelected: (files: File[]) => void;
  disabled?: boolean;
  browseLabel?: string;
}

export function PhotoDropzone({
  onBrowse,
  onFilesSelected,
  disabled,
  browseLabel = 'Add PDF or Photos',
}: PhotoDropzoneProps) {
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
        {disabled ? `Max ${UploadLimits.maxFilesPerSession} Files Reached` : browseLabel}
      </button>
    </div>
  );
}
