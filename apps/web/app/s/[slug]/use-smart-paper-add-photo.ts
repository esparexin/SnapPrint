'use client';

import { useState } from 'react';
import type { UploadedDocInfo } from './document-print-workflow-helpers';
import type { AddToLayoutMode } from './smart-paper-add-prompt';
import type { LayoutPrintSpec } from './smart-paper-workflow-actions';
import type { useSmartPaperAdjustment } from './use-smart-paper-adjustment';

type Editor = Pick<
  ReturnType<typeof useSmartPaperAdjustment>,
  'activeFace' | 'faceIdx' | 'setPendingAdd' | 'getActiveFaceSpec'
>;

export function useSmartPaperAddPhoto(
  props: {
    availablePhotos?: readonly UploadedDocInfo[];
    uploadStatus?: { uploadingCount: number };
    onUploadPhoto?: (spec: LayoutPrintSpec | undefined, onCancel: () => void) => void;
    onAddExistingPhoto?: (assetId: string) => void;
  },
  editor: Editor
) {
  const { availablePhotos, uploadStatus, onUploadPhoto, onAddExistingPhoto } = props;
  type TargetFace = Parameters<Editor['setPendingAdd']>[1];
  const [prompt, setPrompt] = useState<{ face?: TargetFace; initialMode?: AddToLayoutMode } | null>(
    null
  );
  const cancelPending = () => editor.setPendingAdd(null);
  const add = (mode: AddToLayoutMode, face: TargetFace, assetId?: string) => {
    if ((uploadStatus?.uploadingCount ?? 0) > 0) return;
    editor.setPendingAdd(mode, face);
    if (assetId) onAddExistingPhoto?.(assetId);
    else
      onUploadPhoto?.(
        mode === 'same_page' ? editor.getActiveFaceSpec(face) : undefined,
        cancelPending
      );
  };
  return {
    onOpenAddPrompt: () => setPrompt({ face: editor.activeFace }),
    onAddToActiveSheet: (face: TargetFace) => {
      if (availablePhotos?.length) setPrompt({ face, initialMode: 'same_page' });
      else add('same_page', face);
    },
    prompt: prompt && {
      activePageNumber: editor.activeFace?.displayPageNumber ?? editor.faceIdx + 1,
      initialMode: prompt.initialMode,
      availablePhotos,
      onCancel: () => setPrompt(null),
      onConfirm: (mode: AddToLayoutMode, assetId?: string) => {
        setPrompt(null);
        add(mode, prompt.face, assetId);
      },
    },
  };
}
