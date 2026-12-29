'use client';

import React, { useState } from 'react';
import { TextareaField, TextInputField } from './form';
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
  const [reasonError, setReasonError] = useState<string | null>(null);
  const canSubmit = phrase === 'CLOSE MY ACCOUNT' && !closing;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedReason = reason.trim();
    if (trimmedReason && trimmedReason.length < 3) {
      setReasonError('If provided, reason must be at least 3 characters.');
      return;
    }
    setReasonError(null);
    if (canSubmit) {
      onConfirm('CLOSE MY ACCOUNT', trimmedReason || undefined);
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
      contentStyle={{ padding: '20px' }}
      footer={
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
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
            form="close-account-form"
            disabled={!canSubmit}
            style={{
              minHeight: '44px',
              padding: '8px 18px',
              backgroundColor: canSubmit ? '#dc2626' : '#fca5a5',
              color: '#ffffff',
              border: 'none',
              borderRadius: '6px',
              fontSize: '0.875rem',
              fontWeight: 600,
              cursor: canSubmit ? 'pointer' : 'not-allowed',
            }}
          >
            {closing ? 'Closing Account...' : 'Permanently Close Account'}
          </button>
        </div>
      }
    >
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
        id="close-account-form"
        onSubmit={handleSubmit}
        noValidate
        style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}
      >
        <TextareaField
          id="closure-reason-input"
          label="Reason for closing"
          optional
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            if (reasonError) setReasonError(null);
          }}
          error={reasonError}
          placeholder="Tell us why you are leaving..."
          rows={2}
          maxLength={500}
        />

        <TextInputField
          id="confirm-phrase-input"
          type="text"
          label={
            <>
              Type <strong>CLOSE MY ACCOUNT</strong> to confirm
            </>
          }
          required
          value={phrase}
          onChange={(e) => setPhrase(e.target.value)}
          placeholder="CLOSE MY ACCOUNT"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="characters"
          spellCheck={false}
          enterKeyHint="done"
          inputClassName="sp-control--danger"
          wrapperStyle={{}}
        />
      </form>
    </ModalSheetShell>
  );
}
