'use client';

import React, { useRef } from 'react';
import { primeSubmittedOrder } from '../../../src/customer-requests';
import type { OrderRecord } from '@snapprint/contracts';
import * as customerStore from '../../../src/customer-client';
import { useExpandedDocs } from '../../hooks/use-expanded-docs';
import { CustomerOfflineBanner } from './customer-status-views';
import { resolvePreviewTarget, summarizeUploadStatus } from './document-print-workflow-helpers';
import { DocumentPrintWorkflowProps } from './document-print-workflow-types';
import { OrderConfirmationView } from './order-confirmation-view';
import { OrderSummaryCard } from './order-summary-card';
import { PhotoUploader } from './photo-uploader';
import type { LayoutUpload } from './smart-paper-workflow-actions';
import { StorefrontDocumentList } from './storefront-document-list';
import { StorefrontPreviewModals } from './storefront-preview-modals';
import { useActiveCustomerOrder } from './use-active-customer-order';
import { useSmartPaperSettings } from './use-smart-paper-settings';
import { useSmartPaperWorkflow } from './use-smart-paper-workflow';
import { useStorefrontDocuments } from './use-storefront-documents';
export function DocumentPrintWorkflow(props: DocumentPrintWorkflowProps) {
  const { slug, sessionId = '', token = '', isNewSession = false, capabilities } = props;
  const session = { slug, sessionId, token };
  const uploadedCbRef =
    useRef<(assetId: string, isImage: boolean, upload?: LayoutUpload) => void>(null);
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
    capabilities?.customPaperSizes
  );
  uploadedCbRef.current = sp.handleAssetUploaded;
  const { expandedIds, toggleExpand, resetExpanded } = useExpandedDocs(docs.map((d) => d.assetId));
  const previewTarget = resolvePreviewTarget(docs, activeConfigs, sp.previewAssetId);
  const handleResetOrder = () => {
    resetExpanded();
    setSubmittedOrder(null);
    sp.resetSmartPaper();
    docState.resetDocuments();
    void props.onRotateSession?.();
  };
  const handleOrderSubmitted = (order: OrderRecord, method?: 'cash' | 'online') => {
    primeSubmittedOrder(slug, token, order);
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
        studioName={props.studioName}
        slug={slug}
        sessionToken={token}
        payment={props.payment}
        customPaperSizes={capabilities?.customPaperSizes}
        initialPaymentMethod={submittedMethod}
        onNewOrder={handleResetOrder}
      />
    );
  }
  return (
    <div className={activeConfigs.length > 0 ? 'sf-workflow--has-sticky' : undefined}>
      {props.isAcceptingOrders === false && <CustomerOfflineBanner />}
      <section className="sf-section">
        <PhotoUploader
          items={items}
          feedback={feedback}
          onDismissFeedback={() => setFeedback(null)}
          onFilesSelected={(f, imgOnly) => {
            const upload = imgOnly ? sp.getPreparedUpload() : undefined;
            const count = docState.handleFilesSelected(f, imgOnly, upload);
            if (imgOnly) sp.finishPicker(count > 0);
          }}
          onPickerCancelled={() => sp.finishPicker(false)}
          onRetry={docState.handleRetryUpload}
          onCancel={docState.handleCancelUpload}
          onDelete={docState.handleDeleteItem}
          registerUploadTrigger={sp.registerUploadTrigger}
        />
      </section>
      <StorefrontDocumentList
        docs={docs}
        activeConfigs={activeConfigs}
        printRates={props.printRates}
        capabilities={capabilities}
        removingKeys={removingKeys}
        expandedIds={expandedIds}
        smartPaperLayout={sp.smartPaperLayout}
        onToggleExpand={toggleExpand}
        onUpdateConfig={onUpdateConfig}
        onPreview={sp.setPreviewAssetId}
        onRemoveAsset={docState.handleRemoveAsset}
      />
      {activeConfigs.length > 0 && (
        <section className="sf-section">
          <OrderSummaryCard
            {...session}
            {...{ capabilities, customPaperSizes: capabilities?.customPaperSizes }}
            {...{
              pageCounts,
              isAcceptingOrders: props.isAcceptingOrders,
              contactPhone: props.contactPhone,
              payment: props.payment,
            }}
            configs={activeConfigs}
            smartPaperLayout={sp.smartPaperLayout}
            onOrderSubmitted={handleOrderSubmitted}
          />
        </section>
      )}
      <StorefrontPreviewModals
        {...session}
        {...{ capabilities, customPaperSizes: capabilities?.customPaperSizes }}
        {...{ docs, pageCounts, previewTarget, sp, resetConfirmation }}
        configs={activeConfigs}
        onUpdateConfig={onUpdateConfig}
        uploadStatus={summarizeUploadStatus(items, feedback)}
      />
    </div>
  );
}
