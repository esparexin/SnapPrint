'use client';

import React from 'react';
import { ModalSheetShell } from '../components/modal-sheet-shell';
import { AdminSubscriptionOverrideForm } from './admin-subscription-override-form';

export interface AdminSubscriptionOverrideModalProps {
  studioId: string;
  studioName: string;
  isOpen: boolean;
  onClose: () => void;
  onUpdated: () => void;
}

export function AdminSubscriptionOverrideModal({
  studioId,
  studioName,
  isOpen,
  onClose,
  onUpdated,
}: AdminSubscriptionOverrideModalProps) {
  return (
    <ModalSheetShell
      isOpen={isOpen}
      onClose={onClose}
      titleId="sub-override-title"
      title="Extend / Override Subscription"
      maxWidth="28rem"
    >
      <div style={{ padding: '1rem 1.25rem 1.25rem' }}>
        <p style={{ fontSize: '0.8125rem', color: '#475569', margin: '0 0 1rem' }}>
          Granting active period or extending plan for{' '}
          <strong style={{ color: '#0f172a' }}>{studioName}</strong>.
        </p>
        <AdminSubscriptionOverrideForm
          studioId={studioId}
          onSuccess={() => {
            onUpdated();
            onClose();
          }}
          onCancel={onClose}
        />
      </div>
    </ModalSheetShell>
  );
}
