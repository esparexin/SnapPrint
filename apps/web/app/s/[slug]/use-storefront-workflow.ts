'use client';

import { useRef, useState } from 'react';
import type { OrderRecord } from '@snapprint/contracts';
import * as customerStore from '../../../src/customer-client';
import { primeSubmittedOrder } from '../../../src/customer-requests';
import { resolvePreviewTarget, summarizeUploadStatus } from './document-print-workflow-helpers';
import {
  buildStorefrontStageActions,
  DocumentPrintWorkflowProps,
} from './document-print-workflow-types';
import type { LayoutUpload } from './smart-paper-workflow-actions';
import { useActiveCustomerOrder } from './use-active-customer-order';
import { useSmartPaperSettings } from './use-smart-paper-settings';
import { useSmartPaperWorkflow } from './use-smart-paper-workflow';
import { useStorefrontDocuments } from './use-storefront-documents';
import { useStorefrontNavigation } from './use-storefront-navigation';

export function useStorefrontWorkflow(props: DocumentPrintWorkflowProps) {
  const { slug, sessionId = '', token = '', isNewSession = false, capabilities } = props;
  const customPaperSizes = capabilities?.customPaperSizes;
  const session = { slug, sessionId, token };
  const uploadedCbRef =
    useRef<(assetId: string, isImage: boolean, upload?: LayoutUpload) => void>(null);
  const [pendingRemoveId, setPendingRemoveId] = useState<string | null>(null);

  const { submittedOrder, setSubmittedOrder, submittedMethod, setSubmittedMethod } =
    useActiveCustomerOrder({ ...session, isNewSession, onRotateSession: props.onRotateSession });

  const docState = useStorefrontDocuments(
    slug,
    sessionId,
    token,
    isNewSession,
    Boolean(submittedOrder),
    props.onSessionCreated,
    capabilities,
    (id, isImg, upload) => uploadedCbRef.current?.(id, isImg, upload)
  );
  const { items, docs, pageCounts, activeConfigs, removingKeys, feedback, setFeedback } = docState;

  const sp = useSmartPaperWorkflow(
    activeConfigs,
    pageCounts,
    setFeedback,
    docState.syncConfigsFromLayout,
    slug && sessionId ? { slug, sessionId, hasDocs: docs.length > 0 } : undefined,
    docs
  );
  const { onUpdateConfig, resetConfirmation } = useSmartPaperSettings(
    sp,
    activeConfigs,
    pageCounts,
    docState.handleUpdateConfig,
    customPaperSizes
  );
  uploadedCbRef.current = sp.handleAssetUploaded;

  const nav = useStorefrontNavigation({
    items,
    docs,
    activeConfigs,
    pageCounts,
    capabilities,
    printRates: props.printRates,
    smartPaperLayout: sp.smartPaperLayout,
    isEditorOpen: Boolean(sp.editor),
  });

  const clearAll = () => {
    sp.resetSmartPaper();
    docState.resetDocuments();
    nav.resetNavigation();
  };
  const handleResetOrder = () => {
    clearAll();
    setSubmittedOrder(null);
    void props.onRotateSession?.();
  };
  const handleOrderSubmitted = (order: OrderRecord, method?: 'cash' | 'online') => {
    primeSubmittedOrder(slug, token, order);
    customerStore.storeCustomerActiveOrder(slug, order);
    clearAll();
    setSubmittedMethod(method ?? 'cash');
    setSubmittedOrder(order);
  };

  const pendingRemoveDoc = pendingRemoveId
    ? (docs.find((d) => d.assetId === pendingRemoveId) ?? null)
    : null;
  const removeConfirmation = pendingRemoveDoc
    ? {
        filename: pendingRemoveDoc.filename,
        isPending: removingKeys.includes(pendingRemoveDoc.assetId),
        onConfirm: () => {
          const targetId = pendingRemoveDoc.assetId;
          setPendingRemoveId(null);
          void docState.handleRemoveAsset(targetId);
        },
        onClose: () => setPendingRemoveId(null),
      }
    : null;

  return {
    shared: { ...session, capabilities, customPaperSizes, pageCounts },
    docState,
    sp,
    nav,
    submittedOrder,
    submittedMethod,
    previewTarget: resolvePreviewTarget(docs, activeConfigs, sp.previewAssetId),
    uploadStatus: summarizeUploadStatus(items, feedback),
    resetConfirmation,
    removeConfirmation,
    onUpdateConfig,
    handleResetOrder,
    registerUploadTrigger: sp.registerUploadTrigger,
    onFilesSelected: (files: File[], imgOnly?: boolean) => {
      const count = docState.handleFilesSelected(
        files,
        imgOnly,
        imgOnly ? sp.getPreparedUpload() : undefined
      );
      if (imgOnly) sp.finishPicker(count > 0);
    },
    stageActions: buildStorefrontStageActions({
      nav,
      docState: { ...docState, handleRemoveAsset: (assetId) => setPendingRemoveId(assetId) },
      onUpdateConfig,
      onEditImage: sp.openEditor,
      onOrderSubmitted: handleOrderSubmitted,
    }),
    summaryFields: { docs, items, activeConfigs, removingKeys, customPaperSizes },
  };
}
