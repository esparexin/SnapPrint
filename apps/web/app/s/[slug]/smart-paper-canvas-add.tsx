'use client';

import React from 'react';

export function SmartPaperInCanvasAddBox(p: {
  style: React.CSSProperties;
  isUploading?: boolean;
  uploadingLabel?: string;
  isGestureActive?: boolean;
  onAdd: () => void;
  onDismiss?: () => void;
}) {
  const wrapCls = p.isGestureActive
    ? 'sf-canvas-add-wrap sf-canvas-add-wrap--dim'
    : 'sf-canvas-add-wrap';
  return (
    <div className={wrapCls} style={p.style}>
      <button
        type="button"
        disabled={p.isUploading}
        aria-busy={p.isUploading || undefined}
        className="sf-canvas-add-btn"
        onClick={p.onAdd}
      >
        <span>{p.isUploading ? p.uploadingLabel || 'Uploading...' : 'Add Photo / Document'}</span>
        {p.isUploading && <span aria-hidden="true" className="sf-canvas-add-progress" />}
      </button>
      {p.onDismiss && !p.isUploading && (
        <button
          type="button"
          aria-label="Hide in-page Add Photo / Document placeholder"
          title="Hide placeholder"
          className="sf-canvas-add-dismiss"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => (e.stopPropagation(), p.onDismiss?.())}
        >
          <span aria-hidden="true" className="sf-canvas-add-dismiss-dot">
            ×
          </span>
        </button>
      )}
    </div>
  );
}

export function SmartPaperBelowAddButton(p: { isUploading?: boolean; onClick: () => void }) {
  return (
    <div className="sf-below-add-wrap">
      <button
        type="button"
        disabled={p.isUploading}
        aria-busy={p.isUploading || undefined}
        onClick={p.onClick}
        className="sf-adjust-btn sf-adjust-btn--outline sf-below-add-btn"
      >
        {p.isUploading ? 'Uploading...' : 'Add Photo / Document'}
      </button>
    </div>
  );
}
