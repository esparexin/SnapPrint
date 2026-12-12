'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import type * as C from '@snapprint/contracts';
import { useDialog } from '../../hooks/use-dialog';
import { UploadedDocInfo } from './document-print-workflow-helpers';
import { SmartPaperAddPrompt } from './smart-paper-add-prompt';
import { SmartPaperEditorActions } from './smart-paper-editor-actions';
import { SmartPaperPlacementEditor } from './smart-paper-placement-editor';
import { ConfirmModal } from '../../components/confirm-modal';
import { SmartPaperStatusBanner } from './smart-paper-status-banner';
import { SmartPaperActiveSubEditor, useEditorCloseGuard } from './smart-paper-sub-editor';
import { useSmartPaperAdjustment } from './use-smart-paper-adjustment';
import { useAdjustDialogPaperBudget } from './use-subeditor-gestures';
type TargetSpec = Pick<C.DocumentPrintConfig, 'paperSize' | 'colorMode' | 'sides'>;
interface Props {
  docs: UploadedDocInfo[];
  configs: C.DocumentPrintConfig[];
  pageCounts: Record<string, number>;
  customPaperSizes?: readonly C.CustomPaperSizeSummary[];
  initialLayout?: C.SmartPaperLayout;
  initialAddMode?: 'same_page' | 'different_page' | null;
  uploadStatus?: { uploadingCount: number; activeFilename?: string; error: string | null };
  onActivePageChange?: (pageNum: number) => void;
  onPrepareUpload?: (spec: TargetSpec | undefined, onCancel: () => void) => void;
  onApply: (layout: C.SmartPaperLayout) => void;
  onAddDocument?: () => void;
  onClose: () => void;
}

export function SmartPaperAdjustmentEditor(p: Props) {
  const ed = useSmartPaperAdjustment(
    p.docs,
    p.configs,
    p.pageCounts,
    p.customPaperSizes,
    p.initialLayout,
    p.initialAddMode
  );
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const [addPromptOpen, setAddPromptOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const onDirtyExit = useCallback(() => setConfirmExitOpen(true), []);
  const reqClose = useEditorCloseGuard(ed.isDirty, p.onClose, onDirtyExit);
  const dlg = useDialog({
    isOpen: !addPromptOpen && !ed.orientationConfirmation,
    onClose: reqClose,
    enableSwipeDown: !ed.isDirty,
  });
  const visibleError = ed.error ?? ed.validationError ?? p.uploadStatus?.error;
  const budgetKey = `${addPromptOpen}:${confirmExitOpen}:${!!ed.subEditor}:${!!visibleError}:${ed.view?.faces.length ?? 0}:${ed.layout?.placements.length ?? 0}:${ed.inCanvasAddDismissed}`;
  useAdjustDialogPaperBudget(dialogRef, budgetKey);
  const activePageNum = ed.activeFace?.displayPageNumber ?? ed.faceIdx + 1;
  useEffect(() => {
    p.onActivePageChange?.(activePageNum);
  }, [activePageNum, p.onActivePageChange]);
  const startUpload = (
    mode: 'same_page' | 'different_page',
    face?: { groupId: string; sheetNumber: number; side: 'front' | 'back' }
  ) => {
    if ((p.uploadStatus?.uploadingCount ?? 0) > 0) return;
    ed.setPendingAdd(mode, face);
    const spec = mode === 'same_page' ? ed.getActiveFaceSpec(face ?? ed.activeFace) : undefined;
    p.onPrepareUpload?.(spec, () => ed.setPendingAdd(null));
    p.onAddDocument?.();
  };
  if (ed.orientationConfirmation) return <ConfirmModal {...ed.orientationConfirmation} />;
  if (addPromptOpen) {
    return (
      <SmartPaperAddPrompt
        activePageNumber={activePageNum}
        onCancel={() => (ed.setPendingAdd(null), setAddPromptOpen(false))}
        onConfirm={(mode) => (setAddPromptOpen(false), startUpload(mode, ed.activeFace))}
      />
    );
  }
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="smart-paper-title"
      className="dialog-overlay"
      onClick={dlg.handleBackdropClick}
    >
      <div
        ref={dialogRef}
        className="dialog-content sf-adjust-dialog"
        onClick={(e) => e.stopPropagation()}
      >
        <div {...dlg.swipeHandlers} className="dialog-drag-handle" aria-hidden="true" />
        <h2 id="smart-paper-title" className="sf-adjust-title">
          Edit Image
        </h2>
        <div className="sf-adjust-body">
          <SmartPaperActiveSubEditor
            {...{ docs: p.docs, customPaperSizes: p.customPaperSizes }}
            configs={p.configs}
            layout={ed.layout}
            subEditor={ed.subEditor}
            aspectRatios={ed.aspectRatios}
            onCardCropChange={ed.setCardCrop}
            onApplyCrop={ed.applyPlacementCrop}
            onCloseSubEditor={() => ed.setSubEditor(null)}
          />
          {ed.layout && ed.view && !ed.subEditor && (
            <SmartPaperPlacementEditor
              docs={p.docs}
              layout={ed.layout}
              view={ed.view}
              selection={ed.selection}
              {...{ faceIdx: ed.faceIdx, orientation: ed.orientation }}
              uploadStatus={p.uploadStatus}
              onSelectIdx={ed.setSelectedIdx}
              onSelectFace={ed.setFaceIdx}
              updatePlacement={ed.updatePlacement}
              onRemovePlacement={ed.removePlacement}
              onAddToActiveSheet={p.onAddDocument ? (f) => startUpload('same_page', f) : undefined}
              inCanvasAddDismissed={ed.inCanvasAddDismissed}
              onDismissInCanvasAdd={ed.dismissInCanvasAdd}
              onOpenAddPrompt={p.onAddDocument ? () => setAddPromptOpen(true) : undefined}
              onReportNaturalAspect={ed.reportNaturalAspect}
            />
          )}
          <SmartPaperStatusBanner
            message={visibleError ?? null}
            hasUnplaced={ed.unplacedIds.length > 0}
            canRetrySamePage={ed.unplacedIds.length > 0 && ed.incompatibleIds.length === 0}
            onRetrySamePage={() => ed.retryUnplaced('same_page')}
            onMoveDifferentPage={() => ed.retryUnplaced('different_page')}
          />
        </div>
        {(!ed.subEditor || confirmExitOpen) && (
          <SmartPaperEditorActions
            confirmExitOpen={confirmExitOpen}
            isValid={ed.isValid}
            onCrop={ed.selection && ed.startCrop}
            onContinueEditing={() => setConfirmExitOpen(false)}
            onDiscardExit={p.onClose}
            onSave={() => {
              const v = ed.confirmLayout();
              if (v) p.onApply(v);
            }}
            onCancel={reqClose}
          />
        )}
      </div>
    </div>
  );
}
