'use client';

import React, { useRef } from 'react';
import { UploadLimits } from '@snapprint/contracts';
import { UPLOAD_FILE_ACCEPT } from '@snapprint/domain';
import {
  attachPickerCancelListener,
  DISMISS_FEEDBACK_BTN_STYLE,
  getFeedbackBannerStyle,
  UploadedDocInfo,
  WorkflowFeedback,
} from './document-print-workflow-helpers';
import { PhotoDropzone } from './photo-dropzone';
import { PhotoItemCard, UploadItem } from './photo-item-card';
import { PlusIcon } from './storefront-icons';

export type { UploadedDocInfo };

interface PhotoUploaderProps {
  items: UploadItem[];
  feedback?: WorkflowFeedback | null;
  onDismissFeedback?: () => void;
  onFilesSelected: (files: File[]) => void;
  onPickerCancelled?: () => void;
  onRetry: (id: string) => void;
  onCancel: (id: string) => void;
  onDelete: (id: string) => void;
  registerUploadTrigger?: (trigger: () => void) => void;
}

export function PhotoUploader(props: PhotoUploaderProps) {
  const { items, feedback, onDismissFeedback, onFilesSelected, onPickerCancelled } = props;
  const { onRetry, onCancel, onDelete, registerUploadTrigger } = props;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pickerOpenRef = useRef(false);
  const focusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingItems = items.filter((i) => i.status !== 'completed');
  const isAtLimit = items.length >= UploadLimits.maxFilesPerSession;

  const openPicker = React.useCallback(() => {
    if (isAtLimit) return;
    pickerOpenRef.current = true;
    attachPickerCancelListener(pickerOpenRef, focusTimerRef, onPickerCancelled);
    fileInputRef.current?.click();
  }, [isAtLimit, onPickerCancelled]);

  React.useEffect(
    () => () => {
      if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
    },
    []
  );

  React.useEffect(() => {
    registerUploadTrigger?.(openPicker);
  }, [registerUploadTrigger, openPicker]);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    pickerOpenRef.current = false;
    if (focusTimerRef.current) {
      clearTimeout(focusTimerRef.current);
      focusTimerRef.current = null;
    }
    if (e.target.files && e.target.files.length > 0) {
      onFilesSelected(Array.from(e.target.files));
      e.target.value = '';
    } else {
      onPickerCancelled?.();
    }
  }

  const addTitle = isAtLimit
    ? `Maximum ${UploadLimits.maxFilesPerSession} files reached`
    : 'Add document or photo';

  return (
    <div>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={UPLOAD_FILE_ACCEPT}
        onChange={handleFileChange}
        style={{ display: 'none' }}
      />
      {feedback && (
        <div
          role={feedback.kind === 'error' ? 'alert' : 'status'}
          aria-live={feedback.kind === 'error' ? 'assertive' : 'polite'}
          style={getFeedbackBannerStyle(feedback.kind)}
        >
          <span style={{ minWidth: 0, flex: 1, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
            {feedback.message}
          </span>
          {onDismissFeedback && (
            <button
              type="button"
              onClick={onDismissFeedback}
              aria-label="Dismiss status message"
              style={DISMISS_FEEDBACK_BTN_STYLE}
            >
              ✕
            </button>
          )}
        </div>
      )}
      {items.length === 0 ? (
        <PhotoDropzone
          onBrowse={openPicker}
          onFilesSelected={onFilesSelected}
          disabled={isAtLimit}
        />
      ) : (
        <div className="sf-fab-wrap">
          <div className="sf-fab-inner">
            <button
              type="button"
              onClick={openPicker}
              disabled={isAtLimit}
              className="sf-fab"
              aria-label="Upload additional documents or photos"
              title={addTitle}
            >
              <PlusIcon size={22} />
            </button>
          </div>
        </div>
      )}
      {pendingItems.length > 0 && (
        <div style={{ marginTop: '6px' }}>
          {pendingItems.map((item) => (
            <PhotoItemCard
              key={item.id}
              item={item}
              onRetry={onRetry}
              onCancel={onCancel}
              onDelete={onDelete}
            />
          ))}
        </div>
      )}

      <p style={{ margin: '8px 0 0', fontSize: '12px', color: '#475569', textAlign: 'center' }}>
        Uploaded documents are automatically deleted after 24 hours.
      </p>
    </div>
  );
}
