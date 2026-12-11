'use client';

import React from 'react';

interface Props {
  confirmExitOpen: boolean;
  isValid: boolean;
  onContinueEditing: () => void;
  onDiscardExit: () => void;
  onSave: () => void;
  onCancel: () => void;
  onCrop?: () => void;
}

export function SmartPaperEditorActions({
  confirmExitOpen,
  isValid,
  onContinueEditing,
  onDiscardExit,
  onSave,
  onCancel,
  onCrop,
}: Props) {
  return (
    <div
      className="sf-adjust-footer"
      role={confirmExitOpen ? 'alertdialog' : undefined}
      aria-label={confirmExitOpen ? 'Unsaved layout changes' : undefined}
    >
      {confirmExitOpen ? (
        <>
          <span className="sf-confirm-exit-text">Unsaved layout changes.</span>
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
              Save &amp; Continue
            </button>
          </div>
        </>
      ) : (
        <div className="sf-adjust-action-group sf-edit-image-action-row">
          <button
            type="button"
            onClick={onCrop}
            disabled={!onCrop}
            className="sf-adjust-btn sf-adjust-btn--outline"
          >
            Crop
          </button>
          <button type="button" onClick={onCancel} className="sf-adjust-btn">
            Cancel
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={!isValid}
            className="sf-adjust-btn--primary"
          >
            Save &amp; Continue
          </button>
        </div>
      )}
    </div>
  );
}
