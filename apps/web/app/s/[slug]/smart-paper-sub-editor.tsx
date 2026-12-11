'use client';

import React, { useCallback, useEffect, useRef } from 'react';
import {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  SmartPaperLayout,
} from '@snapprint/contracts';
import { SmartPaperCardFramer } from './smart-paper-card-framer';
import { SmartPaperCropOverlay } from './smart-paper-crop-overlay';
import { resolveAdjustmentTargets } from './smart-paper-layout-mutations';
import type { UploadedDocInfo } from './document-print-workflow-helpers';

function useSmartPaperBackGuard(
  dirtyRef: React.MutableRefObject<boolean>,
  closeRef: React.MutableRefObject<() => void>,
  onPromptExit: () => void
) {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.history.pushState({ smartPaperEditor: true }, '');
    const onPopState = () => {
      if (dirtyRef.current) {
        window.history.pushState({ smartPaperEditor: true }, '');
        onPromptExit();
      } else closeRef.current();
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [dirtyRef, closeRef, onPromptExit]);
}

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
  layout: SmartPaperLayout | null;
  subEditor: { kind: 'card'; assetId: string } | { kind: 'crop'; index: number } | null;
  aspectRatios: Map<string, number>;
  onCardCropChange: (assetId: string, c: SmartPaperLayout['placements'][number]['crop']) => void;
  onApplyCrop: (c: SmartPaperLayout['placements'][number]['crop'], resolvedAspect?: number) => void;
  onCloseSubEditor: () => void;
}

export function SmartPaperActiveSubEditor(props: SubProps) {
  const {
    docs,
    configs,
    layout,
    subEditor,
    aspectRatios,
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
  const cardBw = card
    ? (configs.find((c) => c.assetId === card.assetId)?.colorMode ?? layout?.colorMode) ===
      'black_and_white'
    : false;
  const cropPlacement =
    subEditor?.kind === 'crop' ? layout?.placements[subEditor.index] : undefined;
  const cropBw = cropPlacement
    ? (configs.find((c) => c.assetId === cropPlacement.assetId)?.colorMode ?? layout?.colorMode) ===
      'black_and_white'
    : false;
  return (
    <>
      {card && (
        <SmartPaperCardFramer
          {...card}
          isGrayscale={cardBw}
          onChangeCrop={(c) => onCardCropChange(card.assetId, c)}
          onDone={onCloseSubEditor}
        />
      )}
      {crop && (
        <SmartPaperCropOverlay
          {...crop}
          isGrayscale={cropBw}
          onApply={onApplyCrop}
          onCancel={onCloseSubEditor}
        />
      )}
    </>
  );
}
