'use client';

import React from 'react';
import {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  SmartPaperLayout,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import { isSupportedSmartPaperImage } from '@snapprint/domain';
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
  pendingExcludeIds?: readonly string[];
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
  triggerUpload: (imageOnly?: boolean) => void;
}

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
  uploadStatus?: { uploadingCount: number; activeFilename?: string; error: string | null };
  onUpdateConfig?: (assetId: string, updated: DocumentPrintConfig) => void;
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
  capabilities,
  previewTarget,
  uploadStatus,
  onUpdateConfig,
  sp,
}: Props) {
  const canAdjustPreview = Boolean(
    previewTarget &&
      isSupportedSmartPaperImage(previewTarget.doc.filename, previewTarget.doc.mimeType)
  );
  const excludeSet = new Set(sp.pendingExcludeIds ?? []);
  const imageDocs = docs.filter(
    (d) => isSupportedSmartPaperImage(d.filename, d.mimeType) && !excludeSet.has(d.assetId)
  );
  const imageIds = new Set(imageDocs.map((d) => d.assetId));
  const imageConfigs = configs.filter((c) => imageIds.has(c.assetId));
  const imagePageCounts = Object.fromEntries(
    imageDocs.map((d) => [d.assetId, pageCounts[d.assetId] ?? d.pageCount])
  );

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
          mimeType={previewTarget.doc.mimeType}
          pageCount={previewTarget.doc.pageCount}
          config={previewTarget.config}
          localPreviewUrl={previewTarget.doc.previewUrl}
          customPaperSizes={customPaperSizes}
          capabilities={capabilities}
          docPhysicalMeta={{
            physicalWidthMm: previewTarget.doc.physicalWidthMm,
            physicalHeightMm: previewTarget.doc.physicalHeightMm,
            hasReliablePhysicalSize: previewTarget.doc.hasReliablePhysicalSize,
          }}
          smartPaperLayout={sp.smartPaperLayout}
          docs={docs}
          onClose={() => sp.setPreviewAssetId(null)}
          onAdjust={
            canAdjustPreview
              ? () => {
                  sp.setPreviewAssetId(null);
                  sp.setEditorOpen(true);
                }
              : undefined
          }
          onUpdateConfig={
            onUpdateConfig
              ? (updated) => onUpdateConfig(previewTarget.config.assetId, updated)
              : undefined
          }
        />
      )}
      {sp.editorOpen && imageConfigs.length > 0 && (
        <SmartPaperAdjustmentEditor
          docs={imageDocs}
          configs={imageConfigs}
          pageCounts={imagePageCounts}
          customPaperSizes={customPaperSizes}
          initialLayout={sp.editorInitialLayout}
          initialAddMode={sp.initialAddMode}
          uploadStatus={uploadStatus}
          onActivePageChange={sp.setActivePageNumber}
          onPrepareUpload={sp.prepareInEditorUpload}
          onApply={sp.applyLayout}
          onAddDocument={() => sp.triggerUpload(true)}
          onClose={sp.closeEditor}
        />
      )}
    </>
  );
}
