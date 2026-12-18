'use client';

import React from 'react';
import { ModalSheetShell } from './modal-sheet-shell';

export interface ConfirmModalProps {
  isOpen?: boolean;
  title: string;
  message: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary';
  isPending?: boolean;
  isNested?: boolean;
  maxWidth?: string;
  hideCancel?: boolean;
  hideCloseButton?: boolean;
  inShell?: boolean;
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
}

export function ConfirmModal({
  isOpen = true,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'primary',
  isPending = false,
  isNested = false,
  maxWidth = '420px',
  hideCancel = false,
  hideCloseButton = false,
  inShell = false,
  onConfirm,
  onClose,
}: ConfirmModalProps) {
  const confirmBtnBg = variant === 'danger' ? '#dc2626' : '#0284c7';

  return (
    <ModalSheetShell
      isOpen={isOpen}
      isNested={isNested}
      inShell={inShell}
      onClose={onClose}
      titleId="confirm-modal-title"
      title={<span style={{ color: variant === 'danger' ? '#b91c1c' : '#0f172a' }}>{title}</span>}
      maxWidth={maxWidth}
      hideCloseButton={hideCloseButton}
      contentStyle={{ padding: 0 }}
    >
      <div className="sf-confirm-body">
        <div className="sf-confirm-message">{message}</div>
        <div
          className={
            hideCancel ? 'sf-confirm-actions sf-confirm-actions--single' : 'sf-confirm-actions'
          }
        >
          {!hideCancel && (
            <button
              type="button"
              onClick={onClose}
              disabled={isPending}
              className="sf-confirm-btn sf-confirm-btn--cancel"
              style={{
                cursor: isPending ? 'not-allowed' : 'pointer',
                opacity: isPending ? 0.6 : 1,
              }}
            >
              {cancelLabel}
            </button>
          )}
          <button
            type="button"
            onClick={() => onConfirm()}
            disabled={isPending}
            className="sf-confirm-btn sf-confirm-btn--primary"
            style={{
              backgroundColor: confirmBtnBg,
              cursor: isPending ? 'not-allowed' : 'pointer',
              opacity: isPending ? 0.7 : 1,
            }}
          >
            {isPending ? 'Please wait...' : confirmLabel}
          </button>
        </div>
      </div>
    </ModalSheetShell>
  );
}
