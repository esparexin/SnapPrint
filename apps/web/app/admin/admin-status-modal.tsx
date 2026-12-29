'use client';

import React, { useState } from 'react';
import {
  PlatformStudioItem,
  StudioStatus,
  UpdatePlatformStudioStatusRequestSchema,
} from '@snapprint/contracts';
import { updatePlatformStudioStatus } from '../../src/platform-admin-client';
import { SelectField, TextareaField } from '../components/form';
import { ModalSheetShell } from '../components/modal-sheet-shell';
import { adminLayoutStyles } from './admin-layout-styles';
import { AdminStatusActions } from './admin-status-actions';

export interface AdminStatusModalProps {
  studio: PlatformStudioItem;
  isOpen: boolean;
  onClose: () => void;
}

export function AdminStatusModal({ studio, isOpen, onClose }: AdminStatusModalProps) {
  const [selectedStatus, setSelectedStatus] = useState<StudioStatus>(studio.status);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedStatus === studio.status) {
      onClose();
      return;
    }

    const requiresReason = selectedStatus === 'suspended' || selectedStatus === 'closed';
    if (requiresReason && reason.trim().length < 3) {
      setError('Please provide a reason of at least 3 characters for suspension/closure.');
      return;
    }

    const parsed = UpdatePlatformStudioStatusRequestSchema.safeParse({
      status: selectedStatus,
      reason: reason.trim() || undefined,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Invalid status update.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await updatePlatformStudioStatus(studio.id, parsed.data);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update studio status');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalSheetShell
      isOpen={isOpen}
      onClose={onClose}
      titleId="admin-status-title"
      title="Manage Studio Status"
      maxWidth="28rem"
    >
      <div style={{ padding: '1rem 1.25rem 1.25rem' }}>
        <p style={{ fontSize: '0.8125rem', color: '#475569', margin: '0 0 1rem' }}>
          Updating status for <strong style={{ color: '#0f172a' }}>{studio.name}</strong> (/
          {studio.slug}).
        </p>

        {error && (
          <div role="alert" style={adminLayoutStyles.errorBanner}>
            {error}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          noValidate
          style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}
        >
          <SelectField
            id="admin-studio-target-status"
            label="Target Status"
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value as StudioStatus)}
          >
            <option value="active">Active (Operational &amp; Accepting Orders)</option>
            <option value="pending_review">Pending Review (Under Verification)</option>
            <option value="suspended">Suspended (Access Halted)</option>
            <option value="closed">Closed (Permanently Inactive)</option>
          </SelectField>

          <TextareaField
            id="admin-studio-status-reason"
            label="Audit Reason"
            required={selectedStatus === 'suspended' || selectedStatus === 'closed'}
            optional={selectedStatus !== 'suspended' && selectedStatus !== 'closed'}
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Provide context for this administrative action..."
          />

          <AdminStatusActions submitting={submitting} onClose={onClose} />
        </form>
      </div>
    </ModalSheetShell>
  );
}
