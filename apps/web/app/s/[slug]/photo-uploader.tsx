'use client';

import React, { useRef } from 'react';
import { UploadLimits } from '@snapprint/contracts';
import { UPLOAD_FILE_ACCEPT, UPLOAD_IMAGE_ACCEPT } from '@snapprint/domain';
import {
  attachPickerCancelListener,
  UploadedDocInfo,
  WorkflowFeedback,
} from './document-print-workflow-helpers';
import { PhotoDropzone, UploadFeedbackBanner } from './photo-dropzone';
import { PhotoItemCard, UploadItem } from './photo-item-card';
import { PlusIcon } from './storefront-icons';

export type { UploadedDocInfo };

interface PhotoUploaderProps {
  items: UploadItem[];
  feedback?: WorkflowFeedback | null;
  browseLabel?: string;
  hideDropzoneAndFab?: boolean;
  hideRetentionHint?: boolean;
  onDismissFeedback?: () => void;
  onFilesSelected: (files: File[], imageOnly?: boolean) => void;
  onPickerCancelled?: () => void;
  onRetry: (id: string) => void;
  onCancel: (id: string) => void;
  onDelete: (id: string) => void;
  registerUploadTrigger?: (trigger: (imageOnly?: boolean) => void) => void;
}

export function PhotoUploader(p: PhotoUploaderProps) {
  const { items, feedback, browseLabel, hideDropzoneAndFab = false, hideRetentionHint = false } = p;
  const { onDismissFeedback, onFilesSelected, onPickerCancelled, onRetry, onCancel, onDelete } = p;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pickerOpenRef = useRef(false);
  const pickerImageOnlyRef = useRef(false);
  const focusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingItems = items.filter((i) => i.status !== 'completed');
  const isAtLimit = items.length >= UploadLimits.maxFilesPerSession;

  const resetPickerMode = React.useCallback(() => {
    pickerImageOnlyRef.current = false;
    if (fileInputRef.current) fileInputRef.current.accept = UPLOAD_FILE_ACCEPT;
  }, []);
  const handleCancelled = React.useCallback(
    () => (resetPickerMode(), onPickerCancelled?.()),
    [resetPickerMode, onPickerCancelled]
  );
  const openPicker = React.useCallback(
    (imageOnly = false) => {
      if (isAtLimit) return;
      pickerOpenRef.current = true;
      pickerImageOnlyRef.current = imageOnly;
      if (fileInputRef.current)
        fileInputRef.current.accept = imageOnly ? UPLOAD_IMAGE_ACCEPT : UPLOAD_FILE_ACCEPT;
      attachPickerCancelListener(pickerOpenRef, focusTimerRef, handleCancelled);
      fileInputRef.current?.click();
    },
    [isAtLimit, handleCancelled]
  );

  React.useEffect(
    () => () => void (focusTimerRef.current && clearTimeout(focusTimerRef.current)),
    []
  );
  React.useEffect(
    () => p.registerUploadTrigger?.(openPicker),
    [p.registerUploadTrigger, openPicker]
  );

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    pickerOpenRef.current = false;
    if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
    focusTimerRef.current = null;
    const imageOnly = pickerImageOnlyRef.current;
    resetPickerMode();
    if (e.target.files && e.target.files.length > 0) {
      onFilesSelected(Array.from(e.target.files), imageOnly);
      e.target.value = '';
    } else onPickerCancelled?.();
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
      {feedback && <UploadFeedbackBanner feedback={feedback} onDismiss={onDismissFeedback} />}
      {!hideDropzoneAndFab && (
        <>
          {items.length === 0 ? (
            <PhotoDropzone
              onBrowse={() => openPicker(false)}
              onFilesSelected={(f) => onFilesSelected(f, false)}
              disabled={isAtLimit}
              browseLabel={browseLabel}
            />
          ) : (
            <div className="sf-fab-wrap">
              <div className="sf-fab-inner">
                <button
                  type="button"
                  onClick={() => openPicker(false)}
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
          {!hideRetentionHint && (
            <p
              style={{ margin: '8px 0 0', fontSize: '12px', color: '#475569', textAlign: 'center' }}
            >
              Uploaded documents are automatically deleted after 24 hours.
            </p>
          )}
        </>
      )}
    </div>
  );
}
