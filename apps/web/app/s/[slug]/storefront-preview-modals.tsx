'use client';

import React from 'react';
import {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  SmartPaperLayout,
} from '@snapprint/contracts';
import { DocumentPreviewModal } from './document-preview-modal';
import { UploadedDocInfo } from './document-print-workflow-helpers';
import { SmartPaperAddPrompt } from './smart-paper-add-prompt';
import { SmartPaperAdjustmentEditor } from './smart-paper-adjustment-editor';

type TargetSpec = Pick<DocumentPrintConfig, 'paperSize' | 'colorMode' | 'sides'>;

interface SmartPaperModalBindings {
  editorOpen: boolean;
  smartPaperLayout?: SmartPaperLayout;
  editorInitialLayout?: SmartPaperLayout;
  pendingAddAssetId?: string | null;
  initialAddMode?: 'same_page' | 'different_page' | null;
  activePageNumber: number;
  setActivePageNumber: (n: number) => void;
  prepareInEditorUpload: (spec: TargetSpec | undefined, onCancel: () => void) => void;
  resolvePendingAdd: (mode: 'same_page' | 'different_page') => void;
  cancelPendingAdd: () => void;
  setPreviewAssetId: (id: string | null) => void;
  setEditorOpen: (open: boolean) => void;
  closeEditor: () => void;
  applyLayout: (layout: SmartPaperLayout) => void;
  triggerUpload: () => void;
}

interface Props {
  slug: string;
  sessionId: string;
  token: string;
  docs: UploadedDocInfo[];
  configs: DocumentPrintConfig[];
  pageCounts: Record<string, number>;
  customPaperSizes?: readonly CustomPaperSizeSummary[];
  previewTarget: { doc: UploadedDocInfo; config: DocumentPrintConfig } | null;
  uploadStatus?: { uploadingCount: number; activeFilename?: string; error: string | null };
  sp: SmartPaperModalBindings;
}

export function StorefrontPreviewModals({
  slug,
  sessionId,
  token,
  docs,
  configs,
  pageCounts,
  customPaperSizes,
  previewTarget,
  uploadStatus,
  sp,
}: Props) {
  return (
    <>
      {sp.pendingAddAssetId && !sp.editorOpen && (
        <SmartPaperAddPrompt
          activePageNumber={sp.activePageNumber}
          title="Add to Printable Layout"
          confirmLabel="Continue"
          onCancel={sp.cancelPendingAdd}
          onConfirm={sp.resolvePendingAdd}
        />
      )}
      {previewTarget && !sp.editorOpen && !sp.pendingAddAssetId && (
        <DocumentPreviewModal
          slug={slug}
          sessionId={sessionId}
          token={token}
          filename={previewTarget.doc.filename}
          pageCount={previewTarget.doc.pageCount}
          config={previewTarget.config}
          localPreviewUrl={previewTarget.doc.previewUrl}
          customPaperSizes={customPaperSizes}
          smartPaperLayout={sp.smartPaperLayout}
          docs={docs}
          onClose={() => sp.setPreviewAssetId(null)}
          onAdjust={() => {
            sp.setPreviewAssetId(null);
            sp.setEditorOpen(true);
          }}
        />
      )}
      {sp.editorOpen && configs.length > 0 && (
        <SmartPaperAdjustmentEditor
          docs={docs}
          configs={configs}
          pageCounts={pageCounts}
          customPaperSizes={customPaperSizes}
          initialLayout={sp.editorInitialLayout}
          initialAddMode={sp.initialAddMode}
          uploadStatus={uploadStatus}
          onActivePageChange={sp.setActivePageNumber}
          onPrepareUpload={sp.prepareInEditorUpload}
          onApply={sp.applyLayout}
          onAddDocument={sp.triggerUpload}
          onClose={sp.closeEditor}
        />
      )}
    </>
  );
}
