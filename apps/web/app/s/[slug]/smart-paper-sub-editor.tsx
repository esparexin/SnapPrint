'use client';

import React, { useCallback, useRef } from 'react';
import {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  SmartPaperLayout,
} from '@snapprint/contracts';
import { SmartPaperAddPrompt } from './smart-paper-add-prompt';
import { SmartPaperCardFramer } from './smart-paper-card-framer';
import { SmartPaperCropOverlay } from './smart-paper-crop-overlay';
import { resolveAdjustmentTargets } from './smart-paper-layout-mutations';
import { useSmartPaperBackGuard } from './use-smart-paper-workflow';
import type { UploadedDocInfo } from './document-print-workflow-helpers';

export function useEditorCloseGuard(
  isDirty: boolean,
  onClose: () => void,
  onPromptExit: () => void
) {
  const dirtyRef = useRef(isDirty);
  const closeRef = useRef(onClose);
  dirtyRef.current = isDirty;
  closeRef.current = onClose;
  useSmartPaperBackGuard(dirtyRef, closeRef, onPromptExit);
  return useCallback(() => {
    if (!dirtyRef.current) closeRef.current();
    else onPromptExit();
  }, [onPromptExit]);
}

interface SubProps {
  docs: UploadedDocInfo[];
  configs: DocumentPrintConfig[];
  customPaperSizes?: readonly CustomPaperSizeSummary[];
  addPromptOpen: boolean;
  activePageNumber: number;
  layout: SmartPaperLayout | null;
  subEditor: { kind: 'card'; assetId: string } | { kind: 'crop'; index: number } | null;
  aspectRatios: Map<string, number>;
  onCancelAdd: () => void;
  onConfirmAdd: (mode: 'same_page' | 'different_page') => void;
  onCardCropChange: (assetId: string, c: SmartPaperLayout['placements'][number]['crop']) => void;
  onApplyCrop: (c: SmartPaperLayout['placements'][number]['crop']) => void;
  onCloseSubEditor: () => void;
}

export function SmartPaperActiveSubEditor(props: SubProps) {
  const {
    docs,
    configs,
    addPromptOpen,
    activePageNumber,
    layout,
    subEditor,
    aspectRatios,
    onCancelAdd,
    onConfirmAdd,
    onCardCropChange,
    onApplyCrop,
    onCloseSubEditor,
  } = props;
  const cropsMap = new Map(
    layout?.placements.filter((p) => p.crop).map((p) => [p.assetId, p.crop!]) ?? []
  );
  const { card, crop } = resolveAdjustmentTargets(docs, configs, {
    layout,
    subEditor,
    cropsByAsset: cropsMap,
    aspectRatios,
  });
  return (
    <>
      {addPromptOpen && (
        <SmartPaperAddPrompt
          activePageNumber={activePageNumber}
          onCancel={onCancelAdd}
          onConfirm={onConfirmAdd}
        />
      )}
      {card && (
        <SmartPaperCardFramer
          {...card}
          onChangeCrop={(c) => onCardCropChange(card.assetId, c)}
          onDone={onCloseSubEditor}
        />
      )}
      {crop && (
        <SmartPaperCropOverlay {...crop} onApply={onApplyCrop} onCancel={onCloseSubEditor} />
      )}
    </>
  );
}
