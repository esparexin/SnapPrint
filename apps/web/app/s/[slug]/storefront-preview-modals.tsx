'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import { ConfirmModal } from '../../components/confirm-modal';
import type { UploadedDocInfo } from './document-print-workflow-helpers';
import { formatCompactFilename } from './format-size-label';
import { collectSmartPaperEditorDocs } from './smart-paper-workflow-actions';

import type { useSmartPaperWorkflow } from './use-smart-paper-workflow';

const DocumentPreviewModal = dynamic(
  () => import('./document-preview-modal').then((m) => m.DocumentPreviewModal),
  { ssr: false }
);
const SmartPaperAdjustmentEditor = dynamic(
  () => import('./smart-paper-adjustment-editor').then((m) => m.SmartPaperAdjustmentEditor),
  { ssr: false }
);

type SmartPaperModalBindings = Pick<
  ReturnType<typeof useSmartPaperWorkflow>,
  | 'editor'
  | 'editorInitialLayout'
  | 'smartPaperLayout'
  | 'additions'
  | 'openEditor'
  | 'closeEditor'
  | 'uploadPhoto'
  | 'addPhoto'
  | 'setPreviewAssetId'
  | 'applyLayout'
>;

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
  removeConfirmation?: {
    filename: string;
    isPending: boolean;
    onConfirm: () => void | Promise<void>;
    onClose: () => void;
  } | null;
  sp: SmartPaperModalBindings;
}

export function StorefrontPreviewModals(p: Props) {
  const { slug, sessionId, token, docs, configs, pageCounts, customPaperSizes } = p;
  const { capabilities, previewTarget, uploadStatus, onUpdateConfig } = p;
  const { resetConfirmation, removeConfirmation, sp } = p;
  const edit =
    sp.editor &&
    collectSmartPaperEditorDocs(
      docs,
      configs,
      pageCounts,
      sp.editor,
      sp.editorInitialLayout,
      sp.smartPaperLayout,
      sp.additions
    );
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
  if (removeConfirmation) {
    return (
      <ConfirmModal
        title="Remove file?"
        message={`Remove "${formatCompactFilename(removeConfirmation.filename, 18)}" from this print order?`}
        confirmLabel={removeConfirmation.isPending ? 'Removing...' : 'Remove'}
        variant="danger"
        hideCloseButton
        isPending={removeConfirmation.isPending}
        onClose={removeConfirmation.onClose}
        onConfirm={removeConfirmation.onConfirm}
      />
    );
  }

  return (
    <>
      {previewTarget && !sp.editor && (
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
          onAdjust={() => sp.openEditor(previewTarget.doc.assetId)}
          onUpdateConfig={
            onUpdateConfig
              ? (updated) => onUpdateConfig(previewTarget.config.assetId, updated)
              : undefined
          }
        />
      )}
      {edit && edit.docs.length > 0 && (
        <SmartPaperAdjustmentEditor
          {...edit}
          customPaperSizes={customPaperSizes}
          initialLayout={sp.editorInitialLayout}
          initialAssetId={sp.editor?.assetId}
          uploadStatus={uploadStatus}
          onUploadPhoto={sp.uploadPhoto}
          onAddExistingPhoto={sp.addPhoto}
          onApply={sp.applyLayout}
          onClose={sp.closeEditor}
        />
      )}
    </>
  );
}
