'use client';

import React, { useState } from 'react';
import { ModalSheetShell } from './modal-sheet-shell';
import { profileStyles } from './user-profile-styles';

interface UserAccountCloseModalProps {
  isOpen: boolean;
  closing: boolean;
  error?: string | null;
  inShell?: boolean;
  isNested?: boolean;
  onClose: () => void;
  onConfirm: (confirmPhrase: 'CLOSE MY ACCOUNT', reason?: string) => Promise<void>;
}

export function UserAccountCloseModal({
  isOpen,
  closing,
  error,
  inShell = false,
  isNested = false,
  onClose,
  onConfirm,
}: UserAccountCloseModalProps) {
  const [phrase, setPhrase] = useState('');
  const [reason, setReason] = useState('');
  const canSubmit = phrase === 'CLOSE MY ACCOUNT' && !closing;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (canSubmit) {
      onConfirm('CLOSE MY ACCOUNT', reason.trim() || undefined);
    }
  };

  return (
    <ModalSheetShell
      isOpen={isOpen}
      onClose={onClose}
      titleId="close-account-modal-title"
      maxWidth="480px"
      inShell={inShell}
      isNested={isNested}
    >
      <div style={profileStyles.container}>
        <h2 id="close-account-modal-title" style={profileStyles.dangerTitle}>
          Close Account Permanently
        </h2>
        <p style={profileStyles.subtext}>
          Closing your account will immediately suspend your print shops, unlink connected printer
          workstations, and revoke all active sessions. This action cannot be undone.
        </p>

        {error && (
          <div role="alert" style={profileStyles.errorBox}>
            {error}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}
        >
          <div>
            <label htmlFor="closure-reason-input" style={profileStyles.label}>
              Reason for closing (optional)
            </label>
            <textarea
              id="closure-reason-input"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Tell us why you are leaving..."
              rows={2}
              style={profileStyles.input}
            />
          </div>

          <div>
            <label htmlFor="confirm-phrase-input" style={profileStyles.dangerLabel}>
              Type <strong>CLOSE MY ACCOUNT</strong> to confirm:
            </label>
            <input
              id="confirm-phrase-input"
              type="text"
              value={phrase}
              onChange={(e) => setPhrase(e.target.value)}
              placeholder="CLOSE MY ACCOUNT"
              autoComplete="off"
              style={profileStyles.dangerInput}
            />
          </div>

          <div
            style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '12px' }}
          >
            <button
              type="button"
              onClick={onClose}
              disabled={closing}
              style={profileStyles.cancelBtn}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              style={{
                minHeight: '44px',
                padding: '8px 18px',
                backgroundColor: canSubmit ? '#dc2626' : '#fca5a5',
                color: '#ffffff',
                border: 'none',
                borderRadius: '6px',
                fontWeight: 600,
                cursor: canSubmit ? 'pointer' : 'not-allowed',
              }}
            >
              {closing ? 'Closing Account...' : 'Permanently Close Account'}
            </button>
          </div>
        </form>
      </div>
    </ModalSheetShell>
  );
}
