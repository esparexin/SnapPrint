'use client';

import React, { useCallback, useState } from 'react';
import {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  SmartPaperLayout,
} from '@snapprint/contracts';
import { useDialog } from '../../hooks/use-dialog';
import { UploadedDocInfo } from './document-print-workflow-helpers';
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
  onApply: (layout: SmartPaperLayout) => void;
  onClearLayout?: () => void;
  onAddDocument?: () => void;
  onClose: () => void;
}

export function SmartPaperAdjustmentEditor(props: Props) {
  const {
    docs,
    configs,
    pageCounts,
    customPaperSizes,
    initialLayout,
    initialAddMode,
    onApply,
    onClearLayout,
    onAddDocument,
    onClose,
  } = props;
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
    isOpen: true,
    onClose: requestClose,
    enableSwipeDown: !editor.isDirty,
  });
  const visibleError = editor.error ?? editor.validationError;
  const activePageNum = editor.faces[editor.faceIdx]?.displayPageNumber ?? editor.faceIdx + 1;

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
        <h2 id="smart-paper-title" style={{ margin: '0 0 10px', fontSize: 18 }}>
          Adjust Page Layout
        </h2>
        <SmartPaperDocSelector
          activePageNumber={activePageNum}
          totalPages={Math.max(1, editor.faces.length)}
          onRequestAddDocument={onAddDocument ? () => setAddPromptOpen(true) : undefined}
        />
        <SmartPaperActiveSubEditor
          docs={docs}
          configs={configs}
          customPaperSizes={customPaperSizes}
          addPromptOpen={addPromptOpen}
          activePageNumber={activePageNum}
          layout={editor.layout}
          subEditor={editor.subEditor}
          aspectRatios={editor.aspectRatios}
          onCancelAdd={() => setAddPromptOpen(false)}
          onConfirmAdd={(mode) => {
            editor.setPendingMode(mode);
            setAddPromptOpen(false);
            onAddDocument?.();
          }}
          onCardCropChange={editor.setCardCrop}
          onApplyCrop={editor.applyPlacementCrop}
          onCloseSubEditor={() => editor.setSubEditor(null)}
        />
        {editor.layout && (
          <SmartPaperPlacementEditor
            layout={editor.layout}
            docs={docs}
            customPaperSizes={customPaperSizes}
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
