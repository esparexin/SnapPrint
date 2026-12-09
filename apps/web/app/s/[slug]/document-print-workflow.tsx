'use client';

import React, { useEffect, useState } from 'react';
import type { OrderRecord } from '@snapprint/contracts';
import * as customerStore from '../../../src/customer-client';
import { useExpandedDocs } from '../../hooks/use-expanded-docs';
import { CustomerOfflineBanner } from './customer-status-views';
import { DocumentConfigForm } from './document-config-form';
import { DocumentPreviewModal } from './document-preview-modal';
import { createDefaultConfig, resolvePreviewTarget } from './document-print-workflow-helpers';
import { DocumentPrintWorkflowProps } from './document-print-workflow-types';
import { OrderConfirmationView } from './order-confirmation-view';
import { OrderSummaryCard } from './order-summary-card';
import { PhotoUploader } from './photo-uploader';
import { useStorefrontDocuments } from './use-storefront-documents';

export function DocumentPrintWorkflow({
  slug,
  studioName,
  contactPhone,
  sessionId = '',
  token = '',
  isNewSession = false,
  payment,
  isAcceptingOrders = true,
  printRates,
  capabilities,
  onSessionCreated,
}: DocumentPrintWorkflowProps) {
  const [previewAssetId, setPreviewAssetId] = useState<string | null>(null);
  const [submittedOrder, setSubmittedOrder] = useState<OrderRecord | null>(null);
  const [submittedMethod, setSubmittedMethod] = useState<'cash' | 'online'>('cash');

  useEffect(() => {
    if (isNewSession) {
      return customerStore.clearStoredCustomerActiveOrder(slug), setSubmittedOrder(null);
    }
    const ord = customerStore.getStoredCustomerActiveOrder(slug);
    if (ord && ord.status !== 'completed' && ord.status !== 'cancelled') setSubmittedOrder(ord);
    customerStore.getValidStoredCustomerActiveOrder(slug, sessionId, token).then(setSubmittedOrder);
  }, [slug, sessionId, token, isNewSession]);
  const docState = useStorefrontDocuments(
    slug,
    sessionId,
    token,
    isNewSession,
    Boolean(submittedOrder),
    onSessionCreated,
    capabilities
  );
  const { items, docs, activeConfigs, removingKeys, feedback, setFeedback } = docState;
  const { expandedIds, toggleExpand, resetExpanded } = useExpandedDocs(docs.map((d) => d.assetId));
  const previewTarget = resolvePreviewTarget(docs, activeConfigs, previewAssetId);
  const pageCounts = Object.fromEntries(docs.map((d) => [d.assetId, d.pageCount]));
  const handleResetOrder = () => {
    customerStore.clearStoredCustomerActiveOrder(slug);
    customerStore.clearStoredCustomerSession(slug);
    resetExpanded();
    setSubmittedOrder(null);
    setPreviewAssetId(null);
    docState.resetDocuments();
  };
  const handleOrderSubmitted = (order: OrderRecord, method?: 'cash' | 'online') => {
    customerStore.storeCustomerActiveOrder(slug, order);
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
          onFilesSelected={docState.handleFilesSelected}
          onRetry={docState.handleRetryUpload}
          onCancel={docState.handleCancelUpload}
          onDelete={docState.handleDeleteItem}
        />
      </section>
      {docs.length > 0 && (
        <section className="sf-section">
          {docs.map((doc, idx) => (
            <DocumentConfigForm
              key={doc.assetId}
              config={activeConfigs[idx] || createDefaultConfig(doc.assetId, capabilities)}
              filename={doc.filename}
              pageCount={doc.pageCount}
              hasReliablePhysicalSize={doc.hasReliablePhysicalSize}
              printRates={printRates}
              capabilities={capabilities}
              isRemoving={removingKeys.includes(doc.assetId)}
              isExpanded={expandedIds.includes(doc.assetId)}
              onToggleExpand={() => toggleExpand(doc.assetId)}
              onUpdate={(u) => docState.handleUpdateConfig(doc.assetId, u)}
              onPreview={() => setPreviewAssetId(doc.assetId)}
              onRemove={() => docState.handleRemoveAsset(doc.assetId)}
            />
          ))}
        </section>
      )}
      {activeConfigs.length > 0 && (
        <section className="sf-section">
          <OrderSummaryCard
            slug={slug}
            sessionId={sessionId}
            token={token}
            configs={activeConfigs}
            pageCounts={pageCounts}
            onOrderSubmitted={handleOrderSubmitted}
            isAcceptingOrders={isAcceptingOrders}
            customPaperSizes={capabilities?.customPaperSizes}
            capabilities={capabilities}
            contactPhone={contactPhone}
            payment={payment}
          />
        </section>
      )}
      {previewTarget && (
        <DocumentPreviewModal
          slug={slug}
          sessionId={sessionId}
          token={token}
          filename={previewTarget.doc.filename}
          pageCount={previewTarget.doc.pageCount}
          config={previewTarget.config}
          customPaperSizes={capabilities?.customPaperSizes}
          onClose={() => setPreviewAssetId(null)}
        />
      )}
    </div>
  );
}
