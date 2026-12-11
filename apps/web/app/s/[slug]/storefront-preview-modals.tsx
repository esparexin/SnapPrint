'use client';

import React from 'react';
import {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  SmartPaperLayout,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import { ConfirmModal } from '../../components/confirm-modal';
import { DocumentPreviewModal } from './document-preview-modal';
import type { UploadedDocInfo } from './document-print-workflow-helpers';
import { filterSmartPaperImageConfigs } from './smart-paper-workflow-actions';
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
  resetConfirmation?: { reason: string; onConfirm: () => void; onClose: () => void } | null;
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
  resetConfirmation,
  sp,
}: Props) {
  const { spConfigs: imageConfigs, spPageCounts: imagePageCounts } = filterSmartPaperImageConfigs(
    configs,
    pageCounts,
    docs,
    new Set(sp.pendingExcludeIds)
  );
  const imageDocs = docs.filter((doc) => doc.assetId in imagePageCounts);
  if (resetConfirmation) {
    return (
      <ConfirmModal
        title="Reset saved image adjustments?"
        message={`${resetConfirmation.reason} Applying this setting will clear the saved Smart Paper layout and its image adjustments.`}
        confirmLabel="Reset and apply"
        variant="danger"
        onClose={resetConfirmation.onClose}
        onConfirm={resetConfirmation.onConfirm}
      />
    );
  }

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
          onAdjust={() => {
            sp.setPreviewAssetId(null);
            sp.setEditorOpen(true);
          }}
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
