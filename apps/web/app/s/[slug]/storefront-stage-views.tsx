'use client';

import React from 'react';
import { createDefaultConfig } from './document-print-workflow-helpers';
import type { StorefrontStageViewsProps } from './document-print-workflow-types';
import { OrderSummaryCard } from './order-summary-card';
import { StorefrontConfigureCard } from './storefront-configure-card';
import { StorefrontFileSummary } from './storefront-file-summary';
import { StorefrontPreviewPanel } from './storefront-preview-panel';

export function StorefrontStageViews(p: StorefrontStageViewsProps) {
  const { workflow, docs, activeConfigs, actions } = p;
  const activeIdx = docs.findIndex((d) => d.assetId === workflow.activeAssetId);
  const activeDoc = activeIdx >= 0 ? docs[activeIdx] : docs[0];
  const activeConfig =
    (activeDoc && activeConfigs[activeIdx]) ||
    (activeDoc && createDefaultConfig(activeDoc.assetId, p.capabilities, activeDoc));
  const activeState = workflow.activeItemState ?? workflow.itemStates[0];
  const summary = (onSelectItem: (id: string) => void, includePending: boolean) => (
    <StorefrontFileSummary
      docs={docs}
      itemStates={workflow.itemStates}
      activeAssetId={workflow.activeAssetId}
      pendingItems={includePending ? p.items.filter((i) => i.status !== 'completed') : []}
      removingKeys={p.removingKeys}
      onSelectItem={onSelectItem}
      onRemoveAsset={actions.onRemoveAsset}
      onRetryUpload={actions.onRetryUpload}
      onCancelUpload={actions.onCancelUpload}
      onDeletePendingItem={actions.onDeletePendingItem}
    />
  );
  const actionBar = (
    <div className="sf-sticky-bar">
      <div className="sf-sticky-inner sf-stage-actions">
        {workflow.canGoBack && (
          <button type="button" onClick={actions.onBack} className="sf-adjust-btn">
            Back
          </button>
        )}
        <button
          type="button"
          disabled={!workflow.canContinueFromStage}
          onClick={actions.onContinue}
          className="sf-primary-cta"
        >
          {workflow.nextActionLabel}
        </button>
      </div>
    </div>
  );
  if (workflow.stage === 'upload') {
    return docs.length === 0 ? null : (
      <section className="sf-section">
        {summary(actions.onEditItemInConfigure, false)}
        {actionBar}
      </section>
    );
  }
  if (workflow.stage === 'configure' && activeDoc && activeConfig && activeState) {
    const showListOnly = docs.length > 1 && !workflow.isConfigureExpanded;
    return (
      <section className={showListOnly ? 'sf-section' : 'sf-section sf-configure--fullscreen'}>
        {showListOnly ? (
          summary(actions.onSelectItem, false)
        ) : (
          <StorefrontConfigureCard
            doc={activeDoc}
            config={activeConfig}
            itemState={activeState}
            printRates={p.printRates}
            capabilities={p.capabilities}
            isRemoving={p.removingKeys.includes(activeDoc.assetId)}
            onUpdate={(updated) => actions.onUpdateConfig(activeDoc.assetId, updated)}
            onEditImage={
              activeState.kind === 'image'
                ? () => actions.onEditImage(activeDoc.assetId)
                : undefined
            }
            onClose={docs.length > 1 ? actions.onCollapseConfigure : undefined}
            onRemove={() => actions.onRemoveAsset(activeDoc.assetId)}
          />
        )}
        {actionBar}
      </section>
    );
  }
  if (workflow.stage === 'preview' && activeDoc && activeConfig && activeState) {
    return (
      <section className="sf-section">
        {docs.length > 1 && (
          <div className="sf-preview-tabs" role="tablist" aria-label="Files to preview">
            {docs.map((doc) => (
              <button
                key={doc.assetId}
                type="button"
                role="tab"
                aria-selected={doc.assetId === activeDoc.assetId}
                onClick={() => actions.onSelectItem(doc.assetId)}
                className={
                  doc.assetId === activeDoc.assetId ? 'sf-seg-btn sf-seg-btn--active' : 'sf-seg-btn'
                }
              >
                {doc.filename}
              </button>
            ))}
          </div>
        )}
        <StorefrontPreviewPanel
          slug={p.slug}
          sessionId={p.sessionId}
          token={p.token}
          doc={activeDoc}
          config={activeConfig}
          docs={docs}
          customPaperSizes={p.customPaperSizes}
          capabilities={p.capabilities}
          smartPaperLayout={p.smartPaperLayout}
          onEditImage={
            activeState.kind === 'image' ? () => actions.onEditImage(activeDoc.assetId) : undefined
          }
        />
        {actionBar}
      </section>
    );
  }
  return (
    <>
      <section className="sf-section">{summary(actions.onEditItemInConfigure, true)}</section>
      <section className="sf-section">
        <OrderSummaryCard
          slug={p.slug}
          sessionId={p.sessionId}
          token={p.token}
          configs={activeConfigs}
          isAcceptingOrders={p.isAcceptingOrders}
          contactPhone={p.contactPhone}
          payment={p.payment}
          customPaperSizes={p.customPaperSizes}
          capabilities={p.capabilities}
          pageCounts={p.pageCounts}
          smartPaperLayout={p.smartPaperLayout}
          onOrderSubmitted={actions.onOrderSubmitted}
        />
      </section>
    </>
  );
}
