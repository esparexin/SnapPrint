'use client';

import React from 'react';
import { PlusIcon } from './storefront-icons';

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
        aria-label={p.isUploading ? 'Uploading photo' : 'Add Photo'}
        aria-busy={p.isUploading || undefined}
        className="sf-canvas-add-btn"
        onClick={p.onAdd}
      >
        {!p.isUploading && <PlusIcon size={24} />}
      </button>
      {p.isUploading && <PhotoUploadStatus label={p.uploadingLabel} />}
      {p.onDismiss && !p.isUploading && (
        <button
          type="button"
          aria-label="Hide in-page Add Photo placeholder"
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

export function SmartPaperAddButton(p: {
  isUploading?: boolean;
  uploadingLabel?: string;
  onClick: () => void;
}) {
  return (
    <>
      <button
        type="button"
        disabled={p.isUploading}
        aria-label={p.isUploading ? 'Uploading photo' : 'Add Photo'}
        aria-busy={p.isUploading || undefined}
        title="Add Photo"
        onClick={p.onClick}
        className="sf-adjust-btn sf-edit-icon-btn sf-edit-add-btn"
      >
        <PlusIcon />
      </button>
      {p.isUploading && <PhotoUploadStatus label={p.uploadingLabel} />}
    </>
  );
}

function PhotoUploadStatus({ label }: { label?: string }) {
  return (
    <span className="sf-add-upload-status" role="status">
      <span className="sf-add-upload-label">{label ?? 'Uploading…'}</span>
      <span aria-hidden="true" className="sf-canvas-add-progress" />
    </span>
  );
}
