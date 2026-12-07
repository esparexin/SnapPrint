'use client';

import React, { useMemo, useRef, useState } from 'react';
import type { OrderRecord } from '@snapprint/contracts';
import * as customerStore from '../../../src/customer-client';
import { useExpandedDocs } from '../../hooks/use-expanded-docs';
import { CustomerOfflineBanner } from './customer-status-views';
import { resolvePreviewTarget } from './document-print-workflow-helpers';
import { DocumentPrintWorkflowProps } from './document-print-workflow-types';
import { OrderConfirmationView } from './order-confirmation-view';
import { OrderSummaryCard } from './order-summary-card';
import { PhotoUploader } from './photo-uploader';
import { StorefrontDocumentList } from './storefront-document-list';
import { StorefrontPreviewModals } from './storefront-preview-modals';
import { useRestoreActiveOrder, useSmartPaperWorkflow } from './use-smart-paper-workflow';
import { useStorefrontDocuments } from './use-storefront-documents';

export function DocumentPrintWorkflow({
  slug,
  studioName,
  sessionId = '',
  token = '',
  isNewSession = false,
  payment,
  isAcceptingOrders = true,
  printRates,
  capabilities,
  onSessionCreated,
}: DocumentPrintWorkflowProps) {
  const [submittedOrder, setSubmittedOrder] = useState<OrderRecord | null>(null);
  const [submittedMethod, setSubmittedMethod] = useState<'cash' | 'online'>('cash');
  const uploadedCbRef = useRef<((assetId: string) => void) | undefined>(undefined);
  useRestoreActiveOrder(slug, sessionId, token, isNewSession, setSubmittedOrder);

  const docState = useStorefrontDocuments(
    slug,
    sessionId,
    token,
    isNewSession,
    Boolean(submittedOrder),
    onSessionCreated,
    capabilities,
    (id) => uploadedCbRef.current?.(id)
  );
  const { items, docs, activeConfigs, removingKeys, feedback, setFeedback } = docState;
  const pageCounts = useMemo(
    () => Object.fromEntries(docs.map((d) => [d.assetId, d.pageCount])),
    [docs]
  );
  const sp = useSmartPaperWorkflow(activeConfigs, pageCounts, setFeedback);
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
          onFilesSelected={docState.handleFilesSelected}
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
        onToggleExpand={toggleExpand}
        onUpdateConfig={docState.handleUpdateConfig}
        onPreview={sp.setPreviewAssetId}
        onRemoveAsset={docState.handleRemoveAsset}
      />
      {activeConfigs.length > 0 && (
        <section className="sf-section">
          <OrderSummaryCard
            slug={slug}
            sessionId={sessionId}
            token={token}
            configs={activeConfigs}
            pageCounts={pageCounts}
            smartPaperLayout={sp.smartPaperLayout}
            onOrderSubmitted={(order, method) => {
              customerStore.storeCustomerActiveOrder(slug, order);
              setSubmittedMethod(method ?? 'cash');
              setSubmittedOrder(order);
            }}
            isAcceptingOrders={isAcceptingOrders}
            customPaperSizes={capabilities?.customPaperSizes}
            payment={payment}
          />
        </section>
      )}
      <StorefrontPreviewModals
        slug={slug}
        sessionId={sessionId}
        token={token}
        docs={docs}
        configs={activeConfigs}
        pageCounts={pageCounts}
        customPaperSizes={capabilities?.customPaperSizes}
        capabilities={capabilities}
        previewTarget={previewTarget}
        editorOpen={sp.editorOpen}
        smartPaperLayout={sp.smartPaperLayout}
        onClosePreview={() => sp.setPreviewAssetId(null)}
        onOpenEditor={() => sp.setEditorOpen(true)}
        onCloseEditor={() => sp.setEditorOpen(false)}
        onApplyLayout={sp.applyLayout}
        onClearLayout={sp.clearLayout}
        onAddDocument={sp.triggerUpload}
      />
    </div>
  );
}
