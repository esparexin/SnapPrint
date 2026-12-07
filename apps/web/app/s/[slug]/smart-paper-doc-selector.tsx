'use client';

import React from 'react';
import { DocumentPrintConfig } from '@snapprint/contracts';
import { UploadedDocInfo } from './document-print-workflow-helpers';

interface Props {
  docs: UploadedDocInfo[];
  configs: DocumentPrintConfig[];
  combinedIds: ReadonlySet<string>;
  cardIds: ReadonlySet<string>;
  onToggleCombine: (assetId: string) => void;
  onToggleCard: (assetId: string) => void;
  onFrameCard: (assetId: string) => void;
  onAddDocument?: () => void;
}

export function SmartPaperDocSelector({
  docs,
  configs,
  combinedIds,
  cardIds,
  onToggleCombine,
  onToggleCard,
  onFrameCard,
  onAddDocument,
}: Props) {
  const showCombine = configs.length > 1;
  return (
    <div style={{ display: 'grid', gap: 8, marginBottom: 12 }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <span style={{ fontSize: 13, fontWeight: 600 }}>Documents</span>
        {onAddDocument && (
          <button
            type="button"
            onClick={onAddDocument}
            style={{ minHeight: 44, padding: '0 12px' }}
          >
            Add Document
          </button>
        )}
      </div>
      {configs.map((cfg) => {
        const doc = docs.find((d) => d.assetId === cfg.assetId);
        const name = doc?.filename ?? 'Document';
        const isCombined = combinedIds.has(cfg.assetId);
        const isCard = cardIds.has(cfg.assetId);
        return (
          <div
            key={cfg.assetId}
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              padding: '8px 10px',
              border: '1px solid #e2e8f0',
              borderRadius: 6,
            }}
          >
            <div style={{ minWidth: 0, flex: '1 1 160px' }}>
              <div style={{ fontWeight: 600, fontSize: 13, overflowWrap: 'anywhere' }}>{name}</div>
              <div style={{ fontSize: 12, color: '#64748b' }}>
                {doc?.pageCount ?? 1} {(doc?.pageCount ?? 1) === 1 ? 'page' : 'pages'} ·{' '}
                {cfg.copies} {cfg.copies === 1 ? 'copy' : 'copies'}
              </div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {showCombine && (
                <button
                  type="button"
                  aria-pressed={isCombined}
                  onClick={() => onToggleCombine(cfg.assetId)}
                  style={{
                    minHeight: 44,
                    padding: '0 10px',
                    background: isCombined ? '#e0f2fe' : '#f8fafc',
                    border: `1px solid ${isCombined ? '#0284c7' : '#cbd5e1'}`,
                    borderRadius: 6,
                  }}
                >
                  {isCombined ? 'Combined' : 'Separate'}
                </button>
              )}
              <button
                type="button"
                aria-pressed={isCard}
                onClick={() => onToggleCard(cfg.assetId)}
                style={{
                  minHeight: 44,
                  padding: '0 10px',
                  background: isCard ? '#e0f2fe' : '#f8fafc',
                  border: `1px solid ${isCard ? '#0284c7' : '#cbd5e1'}`,
                  borderRadius: 6,
                }}
              >
                Standard Card
              </button>
              {isCard && (
                <button
                  type="button"
                  onClick={() => onFrameCard(cfg.assetId)}
                  style={{ minHeight: 44, padding: '0 10px' }}
                >
                  Frame Card
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
