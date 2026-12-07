'use client';

import React, { useCallback, useRef, useState } from 'react';
import {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  SmartPaperLayout,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import { useDialog } from '../../hooks/use-dialog';
import { UploadedDocInfo } from './document-print-workflow-helpers';
import { SmartPaperCardFramer } from './smart-paper-card-framer';
import { SmartPaperCropOverlay } from './smart-paper-crop-overlay';
import { SmartPaperDocSelector } from './smart-paper-doc-selector';
import { SmartPaperEditorActions } from './smart-paper-editor-actions';
import { SmartPaperPlacementEditor } from './smart-paper-placement-editor';
import { resolveAdjustmentTargets } from './smart-paper-ui-helpers';
import { useSmartPaperAdjustment } from './use-smart-paper-adjustment';
import { useSmartPaperBackGuard } from './use-smart-paper-workflow';

interface Props {
  docs: UploadedDocInfo[];
  configs: DocumentPrintConfig[];
  pageCounts: Record<string, number>;
  customPaperSizes?: readonly CustomPaperSizeSummary[];
  capabilities?: StudioPublicCapabilities;
  initialLayout?: SmartPaperLayout;
  onApply: (layout: SmartPaperLayout) => void;
  onClearLayout?: () => void;
  onAddDocument?: () => void;
  onClose: () => void;
}

export function SmartPaperAdjustmentEditor({
  docs,
  configs,
  pageCounts,
  customPaperSizes,
  capabilities,
  initialLayout,
  onApply,
  onClearLayout,
  onAddDocument,
  onClose,
}: Props) {
  const editor = useSmartPaperAdjustment(
    docs,
    configs,
    pageCounts,
    customPaperSizes,
    initialLayout,
    capabilities
  );
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const dirtyRef = useRef(editor.isDirty);
  const closeRef = useRef(onClose);
  dirtyRef.current = editor.isDirty;
  closeRef.current = onClose;

  const requestClose = useCallback(() => {
    if (!dirtyRef.current) closeRef.current();
    else setConfirmExitOpen(true);
  }, []);

  const { handleBackdropClick, swipeHandlers } = useDialog({
    isOpen: true,
    onClose: requestClose,
    enableSwipeDown: !editor.isDirty,
  });
  useSmartPaperBackGuard(
    dirtyRef,
    closeRef,
    useCallback(() => setConfirmExitOpen(true), [])
  );
  const { card, crop } = resolveAdjustmentTargets(docs, configs, editor);
  const visibleError = editor.error ?? editor.validationError;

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
        <h2 id="smart-paper-title" style={{ margin: '0 0 12px', fontSize: 18 }}>
          Adjust Page Layout
        </h2>
        <SmartPaperDocSelector
          docs={docs}
          configs={configs}
          combinedIds={editor.combinedIds}
          cardIds={editor.cardIds}
          onToggleCombine={editor.toggleCombine}
          onToggleCard={editor.toggleCard}
          onFrameCard={(id) => editor.setSubEditor({ kind: 'card', assetId: id })}
          onAddDocument={onAddDocument}
        />
        {card && (
          <SmartPaperCardFramer
            {...card}
            onChangeCrop={(c) => editor.setCardCrop(card.assetId, c)}
            onDone={() => editor.setSubEditor(null)}
          />
        )}
        {crop && (
          <SmartPaperCropOverlay
            {...crop}
            onApply={editor.applyPlacementCrop}
            onCancel={() => editor.setSubEditor(null)}
          />
        )}
        {editor.layout && (
          <SmartPaperPlacementEditor
            layout={editor.layout}
            docs={docs}
            updatePlacement={editor.updatePlacement}
            onStartCrop={(index) => editor.setSubEditor({ kind: 'crop', index })}
          />
        )}
        {visibleError && (
          <p role="alert" style={{ color: '#b91c1c', fontSize: 13, marginTop: 8 }}>
            {visibleError}
          </p>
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
