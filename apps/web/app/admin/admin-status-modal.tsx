'use client';

import React, { useRef, useState } from 'react';
import {
  PlatformStudioItem,
  StudioStatus,
  UpdatePlatformStudioStatusRequestSchema,
} from '@snapprint/contracts';
import {
  extractFormApiError,
  type FieldErrorMap,
  focusFirstInvalidField,
  mapIssuesToFieldErrors,
} from '../../src/form-validation';
import { updatePlatformStudioStatus } from '../../src/platform-admin-client';
import { FormAlert, SelectField, TextareaField } from '../components/form';
import { ModalSheetShell } from '../components/modal-sheet-shell';
import { AdminStatusActions } from './admin-status-actions';

type StatusFieldKey = 'status' | 'reason';

export interface AdminStatusModalProps {
  studio: PlatformStudioItem;
  isOpen: boolean;
  onClose: () => void;
}

export function AdminStatusModal({ studio, isOpen, onClose }: AdminStatusModalProps) {
  const [selectedStatus, setSelectedStatus] = useState<StudioStatus>(studio.status);
  const [reason, setReason] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrorMap<StatusFieldKey>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reasonRef = useRef<HTMLTextAreaElement | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (selectedStatus === studio.status) return onClose();

    const requiresReason = selectedStatus === 'suspended' || selectedStatus === 'closed';
    if (requiresReason && reason.trim().length < 3) {
      const next = {
        reason: 'Please provide a reason of at least 3 characters for suspension/closure.',
      };
      setFieldErrors(next);
      focusFirstInvalidField(['reason'], next, { reason: reasonRef });
      return;
    }

    const parsed = UpdatePlatformStudioStatusRequestSchema.safeParse({
      status: selectedStatus,
      reason: reason.trim() || undefined,
    });
    if (!parsed.success) {
      const mapped = mapIssuesToFieldErrors<StatusFieldKey>(parsed.error.issues, {
        status: 'status',
        reason: 'reason',
      });
      setFieldErrors(mapped.fieldErrors);
      setError(mapped.formError);
      focusFirstInvalidField(['reason'], mapped.fieldErrors, { reason: reasonRef });
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      await updatePlatformStudioStatus(studio.id, parsed.data);
      onClose();
    } catch (err) {
      const mapped = extractFormApiError<StatusFieldKey>(err, 'Failed to update studio status', {
        fieldMap: { status: 'status', reason: 'reason' },
      });
      if (Object.keys(mapped.fieldErrors).length > 0) {
        setFieldErrors(mapped.fieldErrors);
        focusFirstInvalidField(['reason'], mapped.fieldErrors, { reason: reasonRef });
      }
      setError(mapped.formError);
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
        <FormAlert message={error} style={{ marginBottom: '0.875rem' }} />
        <form
          onSubmit={handleSubmit}
          noValidate
          style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}
        >
          <SelectField
            id="admin-studio-target-status"
            label="Target Status"
            value={selectedStatus}
            error={fieldErrors.status}
            onChange={(e) => (
              setSelectedStatus(e.target.value as StudioStatus), setFieldErrors({})
            )}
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
            error={fieldErrors.reason}
            inputRef={reasonRef}
            onChange={(e) => (
              setReason(e.target.value),
              fieldErrors.reason && setFieldErrors((p) => ({ ...p, reason: undefined }))
            )}
            placeholder="Provide context for this administrative action..."
          />
          <AdminStatusActions submitting={submitting} onClose={onClose} />
        </form>
      </div>
    </ModalSheetShell>
  );
}
