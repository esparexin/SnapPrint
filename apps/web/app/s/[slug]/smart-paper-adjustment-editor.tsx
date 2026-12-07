'use client';

import React from 'react';
import {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  SmartPaperLayout,
} from '@snapprint/contracts';
import { useDialog } from '../../hooks/use-dialog';
import { useSmartPaperAdjustment } from './use-smart-paper-adjustment';
import { SmartPaperPlacementEditor } from './smart-paper-placement-editor';
import { SmartPaperSourceDimensions } from './smart-paper-source-dimensions';

interface SmartPaperAdjustmentEditorProps {
  configs: DocumentPrintConfig[];
  pageCounts: Record<string, number>;
  customPaperSizes?: readonly CustomPaperSizeSummary[];
  onApply: (layout: SmartPaperLayout) => void;
  onClose: () => void;
}

export function SmartPaperAdjustmentEditor({
  configs,
  pageCounts,
  customPaperSizes,
  onApply,
  onClose,
}: SmartPaperAdjustmentEditorProps) {
  const editor = useSmartPaperAdjustment(configs, pageCounts, customPaperSizes);
  const { handleBackdropClick, swipeHandlers } = useDialog({
    isOpen: true,
    onClose,
    enableSwipeDown: true,
  });
  const firstConfig = configs[0];
  function applyLayout() {
    const layout = editor.confirmLayout();
    if (layout) onApply(layout);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="smart-paper-title"
      className="dialog-overlay"
      onClick={handleBackdropClick}
    >
      <div
        className="dialog-content"
        style={{ maxWidth: 680, padding: 24 }}
        onClick={(event) => event.stopPropagation()}
      >
        <div {...swipeHandlers} className="dialog-drag-handle" aria-hidden="true" />
        <h2 id="smart-paper-title" style={{ margin: '0 0 8px', fontSize: 20 }}>
          Preview &amp; adjust paper layout
        </h2>
        <p style={{ margin: '0 0 16px', color: '#475569' }}>
          {editor.paper
            ? `${editor.paper.name} · ${editor.paper.widthMm} × ${editor.paper.heightMm} mm`
            : 'Paper dimensions are unavailable.'}
        </p>
        <SmartPaperSourceDimensions
          configs={configs}
          dimensions={editor.sourceDimensions}
          onChange={editor.setSourceDimension}
        />
        {firstConfig && firstConfig.scaling === 'actual_size' && (
          <p style={{ margin: '8px 0', color: '#64748b', fontSize: 13 }}>
            Confirm the physical dimensions for each source document.
          </p>
        )}
        <button
          type="button"
          onClick={editor.generateLayout}
          style={{ minHeight: 44, margin: '8px 0 16px' }}
        >
          Arrange pages
        </button>
        {editor.layout && (
          <SmartPaperPlacementEditor
            layout={editor.layout}
            updatePlacement={editor.updatePlacement}
          />
        )}
        {editor.error && (
          <p role="alert" style={{ color: '#b91c1c' }}>
            {editor.error}
          </p>
        )}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
          <button type="button" onClick={onClose} style={{ minHeight: 44 }}>
            Cancel
          </button>
          <button
            type="button"
            onClick={applyLayout}
            disabled={!editor.layout}
            style={{ minHeight: 44 }}
          >
            Use this layout
          </button>
        </div>
      </div>
    </div>
  );
}
