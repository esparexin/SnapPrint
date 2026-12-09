'use client';

import React, { useState } from 'react';
import { PlatformUserItem } from '@snapprint/contracts';
import { createPlatformAdminUser } from '../../src/platform-admin-client';
import { ModalSheetShell } from '../components/modal-sheet-shell';
import { adminLayoutStyles } from './admin-layout-styles';
import { adminTableStyles } from './admin-table-styles';

export interface AdminCreateUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (user: PlatformUserItem) => void;
}

export function AdminCreateUserModal({ isOpen, onClose, onCreated }: AdminCreateUserModalProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) {
      setError('Name and valid email are required.');
      return;
    }
    setSubmitting(true);
    setError(null);

    try {
      const res = await createPlatformAdminUser({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim() || undefined,
      });
      onCreated(res.user);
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

        <form onSubmit={handleSubmit}>
          <div style={adminTableStyles.formGroup}>
            <label htmlFor="admin-create-name" style={adminTableStyles.formLabel}>
              Full Name <span style={{ color: '#dc2626' }}>*</span>
            </label>
            <input
              id="admin-create-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Anand Kumar"
              style={adminTableStyles.formControl}
            />
          </div>

          <div style={adminTableStyles.formGroup}>
            <label htmlFor="admin-create-email" style={adminTableStyles.formLabel}>
              Email Address <span style={{ color: '#dc2626' }}>*</span>
            </label>
            <input
              id="admin-create-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@snapprint.in"
              style={adminTableStyles.formControl}
            />
          </div>

          <div style={adminTableStyles.formGroup}>
            <label htmlFor="admin-create-phone" style={adminTableStyles.formLabel}>
              Phone Number (Optional)
            </label>
            <input
              id="admin-create-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              style={adminTableStyles.formControl}
            />
          </div>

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
