'use client';

import React, { useState } from 'react';
import { PlatformStudioItem, StudioStatus } from '@snapprint/contracts';
import { updatePlatformStudioStatus } from '../../src/platform-admin-client';
import { ModalSheetShell } from '../components/modal-sheet-shell';
import { adminLayoutStyles } from './admin-layout-styles';
import { AdminStatusActions } from './admin-status-actions';
import { adminTableStyles } from './admin-table-styles';

export interface AdminStatusModalProps {
  studio: PlatformStudioItem;
  isOpen: boolean;
  onClose: () => void;
  onUpdated: (updated: PlatformStudioItem) => void;
}

export function AdminStatusModal({ studio, isOpen, onClose, onUpdated }: AdminStatusModalProps) {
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

    setSubmitting(true);
    setError(null);

    try {
      const res = await updatePlatformStudioStatus(studio.id, {
        status: selectedStatus as 'active' | 'suspended' | 'pending_review' | 'closed',
        reason: reason.trim() || undefined,
      });
      onUpdated(res.studio);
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

        <form onSubmit={handleSubmit}>
          <div style={adminTableStyles.formGroup}>
            <label htmlFor="admin-studio-target-status" style={adminTableStyles.formLabel}>
              Target Status
            </label>
            <select
              id="admin-studio-target-status"
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value as StudioStatus)}
              style={adminTableStyles.formControl}
            >
              <option value="active">Active (Operational &amp; Accepting Orders)</option>
              <option value="pending_review">Pending Review (Under Verification)</option>
              <option value="suspended">Suspended (Access Halted)</option>
              <option value="closed">Closed (Permanently Inactive)</option>
            </select>
          </div>

          <div style={adminTableStyles.formGroup}>
            <label htmlFor="admin-studio-status-reason" style={adminTableStyles.formLabel}>
              Audit Reason{' '}
              {selectedStatus === 'suspended' || selectedStatus === 'closed' ? (
                <span style={{ color: '#dc2626' }}>*</span>
              ) : (
                <span style={{ color: '#94a3b8', fontWeight: 400 }}>(Optional)</span>
              )}
            </label>
            <textarea
              id="admin-studio-status-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Provide context for this administrative action..."
              style={adminTableStyles.formTextarea}
            />
          </div>

          <AdminStatusActions submitting={submitting} onClose={onClose} />
        </form>
      </div>
    </ModalSheetShell>
  );
}
