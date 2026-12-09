'use client';

import React, { useCallback, useState } from 'react';
import {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  SmartPaperLayout,
} from '@snapprint/contracts';
import { useDialog } from '../../hooks/use-dialog';
import { UploadedDocInfo } from './document-print-workflow-helpers';
import { SmartPaperAddPrompt } from './smart-paper-add-prompt';
import { SmartPaperDocSelector } from './smart-paper-doc-selector';
import { SmartPaperEditorActions } from './smart-paper-editor-actions';
import { SmartPaperPlacementEditor } from './smart-paper-placement-editor';
import { SmartPaperStatusBanner } from './smart-paper-status-banner';
import { SmartPaperActiveSubEditor, useEditorCloseGuard } from './smart-paper-sub-editor';
import { useSmartPaperAdjustment } from './use-smart-paper-adjustment';

interface Props {
  docs: UploadedDocInfo[];
  configs: DocumentPrintConfig[];
  pageCounts: Record<string, number>;
  customPaperSizes?: readonly CustomPaperSizeSummary[];
  initialLayout?: SmartPaperLayout;
  initialAddMode?: 'same_page' | 'different_page' | null;
  uploadStatus?: { uploadingCount: number; error: string | null };
  onApply: (layout: SmartPaperLayout) => void;
  onClearLayout?: () => void;
  onAddDocument?: () => void;
  onClose: () => void;
}

export function SmartPaperAdjustmentEditor(props: Props) {
  const { docs, configs, pageCounts, customPaperSizes, initialLayout, initialAddMode } = props;
  const { uploadStatus, onApply, onClearLayout, onAddDocument, onClose } = props;
  const editor = useSmartPaperAdjustment(
    docs,
    configs,
    pageCounts,
    customPaperSizes,
    initialLayout,
    initialAddMode
  );
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const [addPromptOpen, setAddPromptOpen] = useState(false);
  const openConfirmExit = useCallback(() => setConfirmExitOpen(true), []);
  const requestClose = useEditorCloseGuard(editor.isDirty, onClose, openConfirmExit);
  const { handleBackdropClick, swipeHandlers } = useDialog({
    isOpen: !addPromptOpen,
    onClose: requestClose,
    enableSwipeDown: !editor.isDirty,
  });
  const visibleError = editor.error ?? editor.validationError ?? uploadStatus?.error ?? null;
  const activePageNum = editor.faces[editor.faceIdx]?.displayPageNumber ?? editor.faceIdx + 1;

  if (addPromptOpen) {
    return (
      <SmartPaperAddPrompt
        activePageNumber={activePageNum}
        onCancel={() => {
          editor.setPendingMode(null);
          setAddPromptOpen(false);
        }}
        onConfirm={(mode) => {
          editor.setPendingMode(mode);
          setAddPromptOpen(false);
          onAddDocument?.();
        }}
      />
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="smart-paper-title"
      className="dialog-overlay"
      onClick={handleBackdropClick}
    >
      <div className="dialog-content sf-adjust-dialog" onClick={(e) => e.stopPropagation()}>
        <div {...swipeHandlers} className="dialog-drag-handle" aria-hidden="true" />
        <SmartPaperDocSelector
          activePageNumber={activePageNum}
          totalPages={Math.max(1, editor.faces.length)}
          onRequestAddDocument={onAddDocument ? () => setAddPromptOpen(true) : undefined}
          onClose={requestClose}
        />
        {uploadStatus && uploadStatus.uploadingCount > 0 && (
          <div role="status" className="sf-upload-inline-note">
            Uploading file to session...
          </div>
        )}
        <SmartPaperActiveSubEditor
          {...{ docs, configs, customPaperSizes }}
          layout={editor.layout}
          subEditor={editor.subEditor}
          aspectRatios={editor.aspectRatios}
          onCardCropChange={editor.setCardCrop}
          onApplyCrop={editor.applyPlacementCrop}
          onCloseSubEditor={() => editor.setSubEditor(null)}
        />
        {editor.layout && (
          <SmartPaperPlacementEditor
            {...{ docs, customPaperSizes }}
            layout={editor.layout}
            faceIdx={editor.faceIdx}
            onSelectFace={editor.setFaceIdx}
            updatePlacement={editor.updatePlacement}
            onStartCrop={(index) => editor.setSubEditor({ kind: 'crop', index })}
            onToggleCard={editor.toggleCard}
            onFrameCard={(id) => editor.setSubEditor({ kind: 'card', assetId: id })}
          />
        )}
        {visibleError && (
          <SmartPaperStatusBanner
            message={visibleError}
            hasUnplaced={editor.unplacedIds.length > 0}
            canRetrySamePage={editor.unplacedIds.length > 0 && editor.incompatibleIds.length === 0}
            onRetrySamePage={() => editor.retryUnplaced('same_page')}
            onMoveDifferentPage={() => editor.retryUnplaced('different_page')}
          />
        )}
        <SmartPaperEditorActions
          confirmExitOpen={confirmExitOpen}
          isValid={editor.isValid}
          showUseSeparatePages={Boolean(initialLayout && onClearLayout)}
          onContinueEditing={() => setConfirmExitOpen(false)}
          onDiscardExit={onClose}
          onSave={() => {
            const v = editor.confirmLayout();
            if (v) onApply(v);
          }}
          onResetLayout={editor.resetLayout}
          onUseSeparatePages={onClearLayout}
          onCancel={requestClose}
        />
      </div>
    </div>
  );
}
