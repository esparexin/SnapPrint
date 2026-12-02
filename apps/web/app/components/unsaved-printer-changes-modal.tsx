'use client';

import React from 'react';
import { PendingPrinterAction } from '../hooks/use-printer-expand-state';
import { ModalSheetShell } from './modal-sheet-shell';

interface UnsavedPrinterChangesModalProps {
  pendingAction: PendingPrinterAction | null;
  saving: boolean;
  error: string | null;
  onSaveAndSwitch: () => void;
  onDiscardAndSwitch: () => void;
  onCancel: () => void;
}

const baseBtnStyle: React.CSSProperties = {
  minHeight: '44px',
  padding: '0 14px',
  borderRadius: '6px',
  fontSize: '0.8125rem',
  fontWeight: 600,
  cursor: 'pointer',
};

export function UnsavedPrinterChangesModal({
  pendingAction,
  saving,
  error,
  onSaveAndSwitch,
  onDiscardAndSwitch,
  onCancel,
}: UnsavedPrinterChangesModalProps) {
  const message =
    pendingAction?.type === 'printer'
      ? 'You have unsaved changes. Would you like to save them before switching printers?'
      : 'You have unsaved changes. Would you like to save them before leaving this printer?';

  return (
    <ModalSheetShell
      isOpen={pendingAction !== null}
      onClose={onCancel}
      titleId="unsaved-printer-changes-title"
      title="Unsaved Changes"
      maxWidth="460px"
      contentStyle={{ padding: '20px' }}
    >
      <p style={{ margin: '0 0 16px', fontSize: '0.875rem', color: '#334155', lineHeight: 1.5 }}>
        {message}
      </p>

      {error && (
        <div
          role="alert"
          style={{
            marginBottom: '12px',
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

      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: '8px' }}>
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          style={{
            ...baseBtnStyle,
            border: '1px solid #cbd5e1',
            backgroundColor: '#ffffff',
            color: '#475569',
          }}
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onDiscardAndSwitch}
          disabled={saving}
          style={{
            ...baseBtnStyle,
            border: '1px solid #fecaca',
            backgroundColor: '#fff5f5',
            color: '#b91c1c',
          }}
        >
          Discard Changes
        </button>
        <button
          type="button"
          onClick={onSaveAndSwitch}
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
    </ModalSheetShell>
  );
}
