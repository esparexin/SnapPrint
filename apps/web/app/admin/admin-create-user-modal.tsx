'use client';

import React, { useState } from 'react';
import { CreatePlatformAdminUserRequestSchema } from '@snapprint/contracts';
import { formatIndianMobileE164, validateOptionalIndianMobile } from '@snapprint/domain';
import { createPlatformAdminUser } from '../../src/platform-admin-client';
import { MobileNumberInput, TextInputField } from '../components/form';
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
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const mobileErr = validateOptionalIndianMobile(phone);
    if (mobileErr) {
      setError(mobileErr);
      return;
    }

    const candidate = {
      name: name.trim(),
      email: email.trim().toLowerCase(),
      phone: phone.trim() ? formatIndianMobileE164(phone) : undefined,
    };
    const parsed = CreatePlatformAdminUserRequestSchema.safeParse(candidate);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Name and valid email are required.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await createPlatformAdminUser(parsed.data);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to provision platform admin user');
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
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Anand Kumar"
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
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@snapprint.in"
          />

          <MobileNumberInput
            id="admin-create-phone"
            label="Phone Number"
            optional
            disabled={submitting}
            value={phone}
            onChange={setPhone}
            enterKeyHint="done"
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
