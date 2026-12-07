'use client';

import React, { useCallback, useState } from 'react';
import {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  SmartPaperLayout,
} from '@snapprint/contracts';
import { useDialog } from '../../hooks/use-dialog';
import { UploadedDocInfo } from './document-print-workflow-helpers';
import { SmartPaperCardFramer } from './smart-paper-card-framer';
import { SmartPaperDocSelector } from './smart-paper-doc-selector';
import { SmartPaperEditorActions } from './smart-paper-editor-actions';
import { SmartPaperPlacementEditor } from './smart-paper-placement-editor';
import { useSmartPaperAdjustment } from './use-smart-paper-adjustment';
import { useSmartPaperBackGuard } from './use-smart-paper-workflow';

interface Props {
  docs: UploadedDocInfo[];
  configs: DocumentPrintConfig[];
  pageCounts: Record<string, number>;
  customPaperSizes?: readonly CustomPaperSizeSummary[];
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
    initialLayout
  );
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const dirtyRef = React.useRef(editor.isDirty);
  const closeRef = React.useRef(onClose);
  dirtyRef.current = editor.isDirty;
  closeRef.current = onClose;

  const requestClose = useCallback(() => {
    if (!dirtyRef.current) {
      closeRef.current();
      return;
    }
    setConfirmExitOpen(true);
  }, []);

  const { handleBackdropClick, swipeHandlers } = useDialog({
    isOpen: true,
    onClose: requestClose,
    enableSwipeDown: !editor.isDirty,
  });

  const promptExit = useCallback(() => setConfirmExitOpen(true), []);
  useSmartPaperBackGuard(dirtyRef, closeRef, promptExit);

  const activeCardDoc = editor.activeCardAssetId
    ? docs.find((d) => d.assetId === editor.activeCardAssetId)
    : undefined;

  function handleSave() {
    const validated = editor.confirmLayout();
    if (validated) onApply(validated);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="smart-paper-title"
      className="dialog-overlay"
      onClick={handleBackdropClick}
    >
      <div
        className="dialog-content"
        style={{ width: '100%', maxWidth: 820, maxHeight: '95dvh', overflowY: 'auto', padding: 16 }}
        onClick={(e) => e.stopPropagation()}
      >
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
          onFrameCard={editor.setActiveCardAssetId}
          onAddDocument={onAddDocument}
        />
        {activeCardDoc?.previewUrl && (
          <SmartPaperCardFramer
            filename={activeCardDoc.filename}
            previewUrl={activeCardDoc.previewUrl}
            isPdf={activeCardDoc.filename.toLowerCase().endsWith('.pdf')}
            sourceWidth={activeCardDoc.widthPx ?? 856}
            sourceHeight={activeCardDoc.heightPx ?? 540}
            crop={editor.cropsByAsset.get(activeCardDoc.assetId)}
            onChangeCrop={(crop) => editor.setCardCrop(activeCardDoc.assetId, crop)}
            onDone={() => editor.setActiveCardAssetId(null)}
          />
        )}
        {editor.layout && (
          <SmartPaperPlacementEditor
            layout={editor.layout}
            docs={docs}
            updatePlacement={editor.updatePlacement}
          />
        )}
        {editor.error && (
          <p role="alert" style={{ color: '#b91c1c', fontSize: 13 }}>
            {editor.error}
          </p>
        )}
        <SmartPaperEditorActions
          confirmExitOpen={confirmExitOpen}
          isValid={editor.isValid}
          showUseSeparatePages={Boolean(initialLayout && onClearLayout)}
          onContinueEditing={() => setConfirmExitOpen(false)}
          onDiscardExit={onClose}
          onSave={handleSave}
          onResetLayout={editor.resetLayout}
          onUseSeparatePages={onClearLayout}
          onCancel={requestClose}
        />
      </div>
    </div>
  );
}
