'use client';

import React from 'react';
import {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  SmartPaperLayout,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import { DocumentPreviewModal } from './document-preview-modal';
import { UploadedDocInfo } from './document-print-workflow-helpers';
import { SmartPaperAdjustmentEditor } from './smart-paper-adjustment-editor';

interface Props {
  slug: string;
  sessionId: string;
  token: string;
  docs: UploadedDocInfo[];
  configs: DocumentPrintConfig[];
  pageCounts: Record<string, number>;
  customPaperSizes?: readonly CustomPaperSizeSummary[];
  capabilities?: StudioPublicCapabilities;
  previewTarget: { doc: UploadedDocInfo; config: DocumentPrintConfig } | null;
  editorOpen: boolean;
  smartPaperLayout?: SmartPaperLayout;
  onClosePreview: () => void;
  onOpenEditor: () => void;
  onCloseEditor: () => void;
  onApplyLayout: (layout: SmartPaperLayout) => void;
  onClearLayout: () => void;
  onAddDocument: () => void;
}

export function StorefrontPreviewModals({
  slug,
  sessionId,
  token,
  docs,
  configs,
  pageCounts,
  customPaperSizes,
  capabilities,
  previewTarget,
  editorOpen,
  smartPaperLayout,
  onClosePreview,
  onOpenEditor,
  onCloseEditor,
  onApplyLayout,
  onClearLayout,
  onAddDocument,
}: Props) {
  return (
    <>
      {previewTarget && (
        <DocumentPreviewModal
          slug={slug}
          sessionId={sessionId}
          token={token}
          filename={previewTarget.doc.filename}
          pageCount={previewTarget.doc.pageCount}
          config={previewTarget.config}
          localPreviewUrl={previewTarget.doc.previewUrl}
          customPaperSizes={customPaperSizes}
          onClose={onClosePreview}
          onAdjust={() => {
            onClosePreview();
            onOpenEditor();
          }}
        />
      )}
      {editorOpen && configs.length > 0 && (
        <SmartPaperAdjustmentEditor
          docs={docs}
          configs={configs}
          pageCounts={pageCounts}
          customPaperSizes={customPaperSizes}
          capabilities={capabilities}
          initialLayout={smartPaperLayout}
          onApply={onApplyLayout}
          onClearLayout={onClearLayout}
          onAddDocument={onAddDocument}
          onClose={onCloseEditor}
        />
      )}
    </>
  );
}
