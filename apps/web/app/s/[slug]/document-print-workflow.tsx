'use client';

import React, { useRef } from 'react';
import type { OrderRecord } from '@snapprint/contracts';
import * as customerStore from '../../../src/customer-client';
import { useExpandedDocs } from '../../hooks/use-expanded-docs';
import { CustomerOfflineBanner } from './customer-status-views';
import { resolvePreviewTarget, summarizeUploadStatus } from './document-print-workflow-helpers';
import { DocumentPrintWorkflowProps } from './document-print-workflow-types';
import { OrderConfirmationView } from './order-confirmation-view';
import { OrderSummaryCard } from './order-summary-card';
import { PhotoUploader } from './photo-uploader';
import { StorefrontDocumentList } from './storefront-document-list';
import { StorefrontPreviewModals } from './storefront-preview-modals';
import { useActiveCustomerOrder } from './use-active-customer-order';
import { useSmartPaperWorkflow } from './use-smart-paper-workflow';
import { useStorefrontDocuments } from './use-storefront-documents';

export function DocumentPrintWorkflow(props: DocumentPrintWorkflowProps) {
  const {
    slug,
    studioName,
    contactPhone,
    sessionId = '',
    token = '',
    isNewSession = false,
  } = props;
  const {
    payment,
    isAcceptingOrders = true,
    printRates,
    capabilities,
    onSessionCreated,
    onRotateSession,
  } = props;
  const uploadedCbRef = useRef<((assetId: string, isImage: boolean) => void) | undefined>(
    undefined
  );
  const { submittedOrder, setSubmittedOrder, submittedMethod, setSubmittedMethod } =
    useActiveCustomerOrder({ slug, sessionId, token, isNewSession, onRotateSession });
  const docState = useStorefrontDocuments(
    slug,
    sessionId,
    token,
    isNewSession,
    Boolean(submittedOrder),
    onSessionCreated,
    capabilities,
    (id, isImg) => uploadedCbRef.current?.(id, isImg)
  );
  const { items, docs, pageCounts, activeConfigs, removingKeys, feedback, setFeedback } = docState;
  const sp = useSmartPaperWorkflow(
    activeConfigs,
    pageCounts,
    setFeedback,
    docState.handleRemoveAsset,
    docState.syncConfigsFromLayout,
    docState.inheritAssetSpec,
    slug && sessionId ? { slug, sessionId, hasDocs: docs.length > 0 } : undefined,
    docs
  );
  uploadedCbRef.current = sp.handleAssetUploaded;
  const { expandedIds, toggleExpand, resetExpanded } = useExpandedDocs(docs.map((d) => d.assetId));
  const previewTarget = resolvePreviewTarget(docs, activeConfigs, sp.previewAssetId);
  const handleResetOrder = () => {
    customerStore.clearStoredCustomerActiveOrder(slug);
    customerStore.clearStoredCustomerSession(slug);
    resetExpanded();
    setSubmittedOrder(null);
    sp.resetSmartPaper();
    docState.resetDocuments();
    void onRotateSession?.();
  };
  const handleOrderSubmitted = (order: OrderRecord, method?: 'cash' | 'online') => {
    customerStore.storeCustomerActiveOrder(slug, order);
    sp.resetSmartPaper();
    docState.resetDocuments();
    resetExpanded();
    setSubmittedMethod(method ?? 'cash');
    setSubmittedOrder(order);
  };
  if (submittedOrder) {
    return (
      <OrderConfirmationView
        order={submittedOrder}
        studioName={studioName}
        slug={slug}
        sessionToken={token}
        payment={payment}
        customPaperSizes={capabilities?.customPaperSizes}
        initialPaymentMethod={submittedMethod}
        onNewOrder={handleResetOrder}
      />
    );
  }

  return (
    <div className={activeConfigs.length > 0 ? 'sf-workflow--has-sticky' : undefined}>
      {isAcceptingOrders === false && <CustomerOfflineBanner />}
      <section className="sf-section">
        <PhotoUploader
          items={items}
          feedback={feedback}
          onDismissFeedback={() => setFeedback(null)}
          onFilesSelected={(f, imgOnly) => {
            if (!docState.handleFilesSelected(f, imgOnly) && imgOnly) sp.notifyPickerCancelled();
          }}
          onPickerCancelled={sp.notifyPickerCancelled}
          onRetry={docState.handleRetryUpload}
          onCancel={docState.handleCancelUpload}
          onDelete={docState.handleDeleteItem}
          registerUploadTrigger={sp.registerUploadTrigger}
        />
      </section>
      <StorefrontDocumentList
        docs={docs}
        activeConfigs={activeConfigs}
        printRates={printRates}
        capabilities={capabilities}
        removingKeys={removingKeys}
        expandedIds={expandedIds}
        smartPaperLayout={sp.smartPaperLayout}
        onToggleExpand={toggleExpand}
        onUpdateConfig={docState.handleUpdateConfig}
        onPreview={sp.setPreviewAssetId}
        onRemoveAsset={docState.handleRemoveAsset}
      />
      {activeConfigs.length > 0 && (
        <section className="sf-section">
          <OrderSummaryCard
            {...{ slug, sessionId, token, pageCounts, isAcceptingOrders, contactPhone, payment }}
            configs={activeConfigs}
            smartPaperLayout={sp.smartPaperLayout}
            onOrderSubmitted={handleOrderSubmitted}
            customPaperSizes={capabilities?.customPaperSizes}
            capabilities={capabilities}
          />
        </section>
      )}
      <StorefrontPreviewModals
        {...{ slug, sessionId, token, docs, pageCounts, previewTarget, sp, capabilities }}
        configs={activeConfigs}
        customPaperSizes={capabilities?.customPaperSizes}
        onUpdateConfig={docState.handleUpdateConfig}
        uploadStatus={summarizeUploadStatus(items, feedback)}
      />
    </div>
  );
}
