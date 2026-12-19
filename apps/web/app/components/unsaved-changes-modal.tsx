'use client';

import React from 'react';
import { ModalSheetShell } from './modal-sheet-shell';

export interface UnsavedChangesModalProps {
  isOpen: boolean;
  saving: boolean;
  error: string | null;
  message?: string;
  isNested?: boolean;
  onSaveAndProceed: () => void;
  onDiscardAndProceed: () => void;
  onContinueEditing: () => void;
}

const baseBtnStyle: React.CSSProperties = {
  minHeight: '44px',
  padding: '0 14px',
  borderRadius: '6px',
  fontSize: '0.8125rem',
  fontWeight: 600,
  cursor: 'pointer',
};

const DEFAULT_MESSAGE =
  'You have unsaved changes. Would you like to save them before leaving this screen?';

export function UnsavedChangesModal({
  isOpen,
  saving,
  error,
  message = DEFAULT_MESSAGE,
  isNested = false,
  onSaveAndProceed,
  onDiscardAndProceed,
  onContinueEditing,
}: UnsavedChangesModalProps) {
  const safeClose = () => {
    if (!saving) onContinueEditing();
  };

  return (
    <ModalSheetShell
      isOpen={isOpen}
      isNested={isNested}
      onClose={safeClose}
      titleId="unsaved-changes-title"
      title="Unsaved Changes"
      maxWidth="460px"
      contentStyle={{ padding: '20px' }}
      footer={
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: '8px' }}>
          <button
            type="button"
            onClick={onContinueEditing}
            disabled={saving}
            style={{
              ...baseBtnStyle,
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              color: '#475569',
              cursor: saving ? 'not-allowed' : 'pointer',
            }}
          >
            Continue Editing
          </button>
          <button
            type="button"
            onClick={onDiscardAndProceed}
            disabled={saving}
            style={{
              ...baseBtnStyle,
              border: '1px solid #fecaca',
              backgroundColor: '#fff5f5',
              color: '#b91c1c',
              cursor: saving ? 'not-allowed' : 'pointer',
            }}
          >
            Discard Changes
          </button>
          <button
            type="button"
            onClick={onSaveAndProceed}
            disabled={saving}
            style={{
              ...baseBtnStyle,
              border: 'none',
              backgroundColor: saving ? '#94a3b8' : '#0284c7',
              color: '#ffffff',
              cursor: saving ? 'not-allowed' : 'pointer',
            }}
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      }
    >
      <p style={{ margin: '0 0 12px', fontSize: '0.875rem', color: '#334155', lineHeight: 1.5 }}>
        {message}
      </p>

      {error && (
        <div
          role="alert"
          style={{
            padding: '8px 12px',
            borderRadius: '6px',
            backgroundColor: '#fef2f2',
            color: '#b91c1c',
            fontSize: '0.8125rem',
          }}
        >
          {error}
        </div>
      )}
    </ModalSheetShell>
  );
}
