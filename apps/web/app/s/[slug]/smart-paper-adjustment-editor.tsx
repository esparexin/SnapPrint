'use client';

import React, { useCallback, useRef, useState } from 'react';
import type * as C from '@snapprint/contracts';
import { useDialog } from '../../hooks/use-dialog';
import { UploadedDocInfo } from './document-print-workflow-helpers';
import { SmartPaperAddPrompt } from './smart-paper-add-prompt';
import { useSmartPaperAddPhoto } from './use-smart-paper-add-photo';
import type { LayoutPrintSpec } from './smart-paper-workflow-actions';
import { SmartPaperEditorActions } from './smart-paper-editor-actions';
import { SmartPaperPlacementEditor } from './smart-paper-placement-editor';
import { ConfirmModal } from '../../components/confirm-modal';
import { SmartPaperStatusBanner } from './smart-paper-status-banner';
import { SmartPaperActiveSubEditor, useEditorCloseGuard } from './smart-paper-sub-editor';
import { useSmartPaperAdjustment } from './use-smart-paper-adjustment';
import { useAdjustDialogPaperBudget } from './use-subeditor-gestures';
interface Props {
  docs: UploadedDocInfo[];
  configs: C.DocumentPrintConfig[];
  pageCounts: Record<string, number>;
  customPaperSizes?: readonly C.CustomPaperSizeSummary[];
  initialLayout?: C.SmartPaperLayout;
  initialAssetId?: string;
  uploadStatus?: { uploadingCount: number; activeFilename?: string; error: string | null };
  availablePhotos?: readonly UploadedDocInfo[];
  onUploadPhoto?: (spec: LayoutPrintSpec | undefined, onCancel: () => void) => void;
  onAddExistingPhoto?: (assetId: string) => void;
  onApply: (layout: C.SmartPaperLayout) => string | void;
  onClose: () => void;
}

export function SmartPaperAdjustmentEditor(p: Props) {
  const ed = useSmartPaperAdjustment(
    p.docs,
    p.configs,
    p.pageCounts,
    p.customPaperSizes,
    p.initialLayout,
    p.initialAssetId
  );
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const [saveError, setSaveError] = useState<string>();
  const addPhoto = useSmartPaperAddPhoto(p, ed);
  const dialogRef = useRef<HTMLDivElement>(null);
  const onDirtyExit = useCallback(() => setConfirmExitOpen(true), []);
  const reqClose = useEditorCloseGuard(ed.isDirty, p.onClose, onDirtyExit);
  const dlg = useDialog({
    isOpen: !addPhoto.prompt && !ed.orientationConfirmation,
    onClose: reqClose,
    enableSwipeDown: !ed.isDirty,
  });
  const visibleError = ed.error ?? ed.validationError ?? p.uploadStatus?.error ?? saveError;
  const budgetKey = `${!!addPhoto.prompt}:${confirmExitOpen}:${!!ed.subEditor}:${!!visibleError}:${ed.view?.faces.length ?? 0}:${ed.layout?.placements.length ?? 0}:${ed.inCanvasAddDismissed}`;
  useAdjustDialogPaperBudget(dialogRef, budgetKey);
  if (ed.orientationConfirmation) return <ConfirmModal {...ed.orientationConfirmation} />;
  if (addPhoto.prompt) return <SmartPaperAddPrompt {...addPhoto.prompt} />;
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
              onAddToActiveSheet={p.onUploadPhoto ? addPhoto.onAddToActiveSheet : undefined}
              inCanvasAddDismissed={ed.inCanvasAddDismissed}
              onDismissInCanvasAdd={ed.dismissInCanvasAdd}
              onOpenAddPrompt={p.onUploadPhoto ? addPhoto.onOpenAddPrompt : undefined}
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
            isValid={ed.isValid && !p.uploadStatus?.uploadingCount}
            onCrop={ed.selection && ed.startCrop}
            onContinueEditing={() => setConfirmExitOpen(false)}
            onDiscardExit={p.onClose}
            onSave={() => {
              const v = ed.confirmLayout();
              if (v) setSaveError(p.onApply(v) || undefined);
            }}
            onCancel={reqClose}
          />
        )}
      </div>
    </div>
  );
}
