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
        <div role="alertdialog" aria-label="Unsaved layout changes" className="sf-confirm-exit-box">
          <p className="sf-confirm-exit-text">You have unsaved layout adjustments.</p>
          <div className="sf-adjust-action-group">
            <button type="button" onClick={onContinueEditing} className="sf-adjust-btn">
              Continue Editing
            </button>
            <button
              type="button"
              onClick={onDiscardExit}
              className="sf-adjust-btn sf-adjust-btn--danger"
            >
              Discard &amp; Exit
            </button>
            <button
              type="button"
              onClick={onSave}
              disabled={!isValid}
              className="sf-adjust-btn--primary"
            >
              Save &amp; Exit
            </button>
          </div>
        </div>
      )}
      <div className="sf-adjust-footer">
        <div className="sf-adjust-action-group">
          <button type="button" onClick={onResetLayout} className="sf-adjust-btn">
            Reset Layout
          </button>
          {showUseSeparatePages && onUseSeparatePages && (
            <button type="button" onClick={onUseSeparatePages} className="sf-adjust-btn">
              Use Separate Pages
            </button>
          )}
        </div>
        <div className="sf-adjust-action-group sf-adjust-action-group--primary">
          <button type="button" onClick={onCancel} className="sf-adjust-btn">
            Cancel
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={!isValid}
            className="sf-adjust-btn--primary"
          >
            Save &amp; Exit
          </button>
        </div>
      </div>
    </>
  );
}
