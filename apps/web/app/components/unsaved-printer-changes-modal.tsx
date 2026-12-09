'use client';

import React from 'react';
import { PendingPrinterAction } from '../hooks/use-printer-expand-state';
import { UnsavedChangesModal } from './unsaved-changes-modal';

interface UnsavedPrinterChangesModalProps {
  pendingAction: PendingPrinterAction | null;
  saving: boolean;
  error: string | null;
  onSaveAndSwitch: () => void;
  onDiscardAndSwitch: () => void;
  onCancel: () => void;
}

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
    <UnsavedChangesModal
      isOpen={pendingAction !== null}
      saving={saving}
      error={error}
      message={message}
      onSaveAndProceed={onSaveAndSwitch}
      onDiscardAndProceed={onDiscardAndSwitch}
      onContinueEditing={onCancel}
    />
  );
}
