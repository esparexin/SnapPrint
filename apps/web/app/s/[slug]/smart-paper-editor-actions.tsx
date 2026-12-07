'use client';

import React from 'react';

interface Props {
  confirmExitOpen: boolean;
  isValid: boolean;
  showUseSeparatePages: boolean;
  onContinueEditing: () => void;
  onDiscardExit: () => void;
  onSave: () => void;
  onResetLayout: () => void;
  onUseSeparatePages?: () => void;
  onCancel: () => void;
}

export function SmartPaperEditorActions({
  confirmExitOpen,
  isValid,
  showUseSeparatePages,
  onContinueEditing,
  onDiscardExit,
  onSave,
  onResetLayout,
  onUseSeparatePages,
  onCancel,
}: Props) {
  return (
    <>
      {confirmExitOpen && (
        <div
          role="alertdialog"
          aria-label="Unsaved layout changes"
          style={{
            padding: 12,
            background: '#fffbeb',
            border: '1px solid #fde68a',
            borderRadius: 6,
            marginTop: 12,
          }}
        >
          <p style={{ margin: '0 0 8px', fontSize: 13 }}>You have unsaved layout adjustments.</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button
              type="button"
              onClick={onContinueEditing}
              style={{ minHeight: 44, padding: '0 12px' }}
            >
              Continue Editing
            </button>
            <button
              type="button"
              onClick={onDiscardExit}
              style={{ minHeight: 44, padding: '0 12px' }}
            >
              Discard &amp; Exit
            </button>
            <button
              type="button"
              onClick={onSave}
              disabled={!isValid}
              style={{ minHeight: 44, padding: '0 12px' }}
            >
              Save &amp; Exit
            </button>
          </div>
        </div>
      )}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          gap: 8,
          marginTop: 14,
        }}
      >
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            onClick={onResetLayout}
            style={{ minHeight: 44, padding: '0 12px' }}
          >
            Reset Layout
          </button>
          {showUseSeparatePages && onUseSeparatePages && (
            <button
              type="button"
              onClick={onUseSeparatePages}
              style={{ minHeight: 44, padding: '0 12px' }}
            >
              Use Separate Pages
            </button>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" onClick={onCancel} style={{ minHeight: 44, padding: '0 12px' }}>
            Cancel
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={!isValid}
            style={{
              minHeight: 44,
              padding: '0 16px',
              background: '#0284c7',
              color: '#fff',
              border: 'none',
              borderRadius: 6,
            }}
          >
            Save &amp; Exit
          </button>
        </div>
      </div>
    </>
  );
}
