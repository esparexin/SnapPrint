'use client';

import React from 'react';
import { DocumentPrintWorkflowProps } from './document-print-workflow-types';
import { PhotoUploader } from './photo-uploader';
import { OrderConfirmationView } from './storefront-lazy-views';
import { StorefrontPreviewModals } from './storefront-preview-modals';
import { StorefrontStageViews } from './storefront-stage-views';
import { StorefrontStepHeader } from './storefront-step-header';
import { useStorefrontWorkflow } from './use-storefront-workflow';

export function DocumentPrintWorkflow(props: DocumentPrintWorkflowProps) {
  const wf = useStorefrontWorkflow(props);
  const { docState, sp, nav, shared, summaryFields } = wf;
  const viewKey = wf.submittedOrder
    ? `submitted:${wf.submittedOrder.orderId}`
    : `${nav.workflow.stage}:${nav.workflow.isConfigureExpanded ? (nav.workflow.activeAssetId ?? '') : 'list'}`;
  const prevViewKeyRef = React.useRef(viewKey);

  React.useEffect(() => {
    if (prevViewKeyRef.current === viewKey) return;
    prevViewKeyRef.current = viewKey;
    if (
      typeof window !== 'undefined' &&
      typeof window.scrollTo === 'function' &&
      window.scrollY !== 0
    ) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, [viewKey]);

  if (wf.submittedOrder) {
    return (
      <OrderConfirmationView
        order={wf.submittedOrder}
        studioName={props.studioName}
        slug={shared.slug}
        sessionToken={shared.token}
        payment={props.payment}
        customPaperSizes={summaryFields.customPaperSizes}
        initialPaymentMethod={wf.submittedMethod}
        onNewOrder={wf.handleResetOrder}
      />
    );
  }

  const hasStickyFooter = nav.workflow.stage !== 'upload' || summaryFields.docs.length > 0;
  const hasUploadFlowContent =
    Boolean(docState.feedback) ||
    nav.workflow.stage === 'upload' ||
    (nav.workflow.stage === 'configure' &&
      summaryFields.items.some((item) => item.status !== 'completed'));
  const isConfigureExpandedMulti =
    nav.workflow.stage === 'configure' &&
    summaryFields.docs.length > 1 &&
    nav.workflow.isConfigureExpanded;

  return (
    <div className={hasStickyFooter ? 'sf-workflow sf-workflow--has-sticky' : 'sf-workflow'}>
      <StorefrontStepHeader
        currentStage={nav.workflow.stage}
        stages={nav.workflow.stages}
        showBack={nav.workflow.canGoBack || isConfigureExpandedMulti}
        onBack={isConfigureExpandedMulti ? nav.collapseConfigure : nav.handleBack}
      />
      <div className={hasUploadFlowContent ? 'sf-section' : undefined}>
        <PhotoUploader
          items={summaryFields.items}
          feedback={docState.feedback}
          browseLabel="Choose Files"
          hideDropzoneAndFab={nav.workflow.stage !== 'upload' && nav.workflow.stage !== 'configure'}
          hideRetentionHint={nav.workflow.stage !== 'upload'}
          onDismissFeedback={() => docState.setFeedback(null)}
          onFilesSelected={wf.onFilesSelected}
          onPickerCancelled={() => sp.finishPicker(false)}
          onRetry={docState.handleRetryUpload}
          onCancel={docState.handleCancelUpload}
          onDelete={docState.handleDeleteItem}
          registerUploadTrigger={wf.registerUploadTrigger}
        />
      </div>
      <StorefrontStageViews
        {...shared}
        docs={summaryFields.docs}
        items={summaryFields.items}
        activeConfigs={summaryFields.activeConfigs}
        removingKeys={summaryFields.removingKeys}
        workflow={nav.workflow}
        printRates={props.printRates}
        smartPaperLayout={sp.smartPaperLayout}
        isAcceptingOrders={props.isAcceptingOrders}
        contactPhone={props.contactPhone}
        payment={props.payment}
        actions={wf.stageActions}
      />
      <StorefrontPreviewModals
        {...shared}
        docs={summaryFields.docs}
        previewTarget={wf.previewTarget}
        sp={sp}
        resetConfirmation={wf.resetConfirmation}
        removeConfirmation={wf.removeConfirmation}
        configs={summaryFields.activeConfigs}
        onUpdateConfig={wf.onUpdateConfig}
        uploadStatus={wf.uploadStatus}
      />
    </div>
  );
}
