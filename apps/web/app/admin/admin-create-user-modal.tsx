'use client';

import React, { useRef, useState } from 'react';
import {
  CREATE_ADMIN_FIELD_ORDER,
  type CreateAdminFieldKey,
  extractCreateAdminError,
  validateCreateAdminDraft,
} from '../../src/admin-form-validation';
import { type FieldErrorMap, focusFirstInvalidField } from '../../src/form-validation';
import { createPlatformAdminUser } from '../../src/platform-admin-client';
import { FormAlert, MobileNumberInput, TextInputField } from '../components/form';
import { ModalSheetShell } from '../components/modal-sheet-shell';
import { adminLayoutStyles } from './admin-layout-styles';

export interface AdminCreateUserModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AdminCreateUserModal({ isOpen, onClose }: AdminCreateUserModalProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrorMap<CreateAdminFieldKey>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fieldRefs = {
    name: useRef<HTMLInputElement | null>(null),
    email: useRef<HTMLInputElement | null>(null),
    phone: useRef<HTMLInputElement | null>(null),
  };
  const clearField = (k: CreateAdminFieldKey) =>
    setFieldErrors((p) => (p[k] ? { ...p, [k]: undefined } : p));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const checked = validateCreateAdminDraft(name, email, phone);
    if (!checked.ok) {
      setFieldErrors(checked.fieldErrors);
      focusFirstInvalidField(CREATE_ADMIN_FIELD_ORDER, checked.fieldErrors, fieldRefs);
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      await createPlatformAdminUser(checked.data);
      onClose();
    } catch (err) {
      const mapped = extractCreateAdminError(err);
      if (Object.keys(mapped.fieldErrors).length > 0) {
        setFieldErrors(mapped.fieldErrors);
        focusFirstInvalidField(CREATE_ADMIN_FIELD_ORDER, mapped.fieldErrors, fieldRefs);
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
      titleId="create-admin-title"
      title="Provision Platform Admin"
      maxWidth="28rem"
    >
      <div style={{ padding: '1rem 1.25rem 1.25rem' }}>
        <p style={{ fontSize: '0.8125rem', color: '#475569', margin: '0 0 1rem', lineHeight: 1.4 }}>
          Provision an authorized administrator account with platform-wide governance privileges.
        </p>
        <FormAlert message={error} style={{ marginBottom: '0.875rem' }} />
        <form
          onSubmit={handleSubmit}
          noValidate
          style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}
        >
          <TextInputField
            id="admin-create-name"
            type="text"
            label="Full Name"
            required
            maxLength={120}
            autoComplete="name"
            enterKeyHint="next"
            disabled={submitting}
            value={name}
            error={fieldErrors.name}
            inputRef={fieldRefs.name}
            placeholder="e.g. Anand Kumar"
            onChange={(e) => {
              setName(e.target.value);
              clearField('name');
            }}
          />
          <TextInputField
            id="admin-create-email"
            type="email"
            label="Email Address"
            required
            maxLength={255}
            inputMode="email"
            autoComplete="email"
            enterKeyHint="next"
            disabled={submitting}
            value={email}
            error={fieldErrors.email}
            inputRef={fieldRefs.email}
            placeholder="admin@snapprint.in"
            onChange={(e) => {
              setEmail(e.target.value);
              clearField('email');
            }}
          />
          <MobileNumberInput
            id="admin-create-phone"
            label="Phone Number"
            optional
            disabled={submitting}
            value={phone}
            error={fieldErrors.phone}
            inputRef={fieldRefs.phone}
            enterKeyHint="done"
            onChange={(v) => {
              setPhone(v);
              clearField('phone');
            }}
          />
          <div style={adminLayoutStyles.modalActions}>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="admin-btn admin-btn--secondary"
            >
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="admin-btn admin-btn--primary">
              {submitting ? 'Provisioning...' : 'Provision Admin'}
            </button>
          </div>
        </form>
      </div>
    </ModalSheetShell>
  );
}
