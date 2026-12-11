'use client';

import React from 'react';
import type {
  DocumentPrintConfig,
  SmartPaperLayout,
  StudioPrintRatesContract,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import { DocumentConfigForm } from './document-config-form';
import { createDefaultConfig, UploadedDocInfo } from './document-print-workflow-helpers';

interface Props {
  docs: UploadedDocInfo[];
  activeConfigs: DocumentPrintConfig[];
  printRates?: StudioPrintRatesContract;
  capabilities?: StudioPublicCapabilities;
  removingKeys: string[];
  expandedIds: string[];
  smartPaperLayout?: SmartPaperLayout;
  onToggleExpand: (assetId: string) => void;
  onUpdateConfig: (assetId: string, updated: DocumentPrintConfig) => void;
  onPreview: (assetId: string) => void;
  onRemoveAsset: (assetId: string) => void;
}

export function StorefrontDocumentList({
  docs,
  activeConfigs,
  printRates,
  capabilities,
  removingKeys,
  expandedIds,
  smartPaperLayout,
  onToggleExpand,
  onUpdateConfig,
  onPreview,
  onRemoveAsset,
}: Props) {
  if (docs.length === 0) return null;
  const spSourceIds = new Set(smartPaperLayout?.sources.map((s) => s.assetId));
  return (
    <section className="sf-section">
      {docs.map((doc, idx) => (
        <DocumentConfigForm
          key={doc.assetId}
          config={activeConfigs[idx] || createDefaultConfig(doc.assetId, capabilities, doc)}
          filename={doc.filename}
          mimeType={doc.mimeType}
          pageCount={doc.pageCount}
          hasReliablePhysicalSize={doc.hasReliablePhysicalSize}
          printRates={printRates}
          capabilities={capabilities}
          isRemoving={removingKeys.includes(doc.assetId)}
          isExpanded={expandedIds.includes(doc.assetId)}
          smartPaperActive={spSourceIds.has(doc.assetId)}
          onToggleExpand={() => onToggleExpand(doc.assetId)}
          onUpdate={(updated) => onUpdateConfig(doc.assetId, updated)}
          onPreview={() => onPreview(doc.assetId)}
          onRemove={() => onRemoveAsset(doc.assetId)}
        />
      ))}
    </section>
  );
}
