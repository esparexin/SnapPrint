'use client';

import React, { useRef, useState } from 'react';
import { focusFirstInvalidField } from '../../src/form-validation';
import { FormAlert, TextareaField, TextInputField } from './form';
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

const CONFIRM_PHRASE = 'CLOSE MY ACCOUNT' as const;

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
  const [phraseError, setPhraseError] = useState<string | null>(null);
  const reasonRef = useRef<HTMLTextAreaElement | null>(null);
  const phraseRef = useRef<HTMLInputElement | null>(null);
  const canSubmit = phrase === CONFIRM_PHRASE && !closing;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = reason.trim();
    const nextErrors = {
      reason: trimmed && trimmed.length < 3 ? 'Reason must be at least 3 characters.' : undefined,
      phrase: phrase !== CONFIRM_PHRASE ? `Type ${CONFIRM_PHRASE} to confirm closure.` : undefined,
    };
    setReasonError(nextErrors.reason ?? null);
    setPhraseError(nextErrors.phrase ?? null);
    if (nextErrors.reason || nextErrors.phrase) {
      focusFirstInvalidField(['reason', 'phrase'], nextErrors, {
        reason: reasonRef,
        phrase: phraseRef,
      });
      return;
    }
    if (!closing) onConfirm(CONFIRM_PHRASE, trimmed || undefined);
  };

  const submitBtnStyle: React.CSSProperties = {
    minHeight: '44px',
    padding: '8px 18px',
    backgroundColor: canSubmit ? '#dc2626' : '#fca5a5',
    color: '#ffffff',
    border: 'none',
    borderRadius: '6px',
    fontSize: '0.875rem',
    fontWeight: 600,
    cursor: canSubmit ? 'pointer' : 'not-allowed',
  };

  return (
    <ModalSheetShell
      isOpen={isOpen}
      onClose={onClose}
      titleId="close-account-modal-title"
      maxWidth="480px"
      inShell={inShell}
      isNested={isNested}
      contentStyle={inShell ? { padding: '20px' } : undefined}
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
            style={submitBtnStyle}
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
      <FormAlert message={error} style={{ marginBottom: '12px' }} />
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
          onChange={(e) => (setReason(e.target.value), reasonError && setReasonError(null))}
          error={reasonError}
          inputRef={reasonRef}
          placeholder="Tell us why you are leaving..."
          rows={2}
          maxLength={500}
        />
        <TextInputField
          id="confirm-phrase-input"
          type="text"
          label={
            <>
              Type <strong>{CONFIRM_PHRASE}</strong> to confirm
            </>
          }
          required
          value={phrase}
          onChange={(e) => (setPhrase(e.target.value), phraseError && setPhraseError(null))}
          error={phraseError}
          inputRef={phraseRef}
          placeholder={CONFIRM_PHRASE}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="characters"
          spellCheck={false}
          enterKeyHint="done"
          wrapperStyle={{}}
        />
      </form>
    </ModalSheetShell>
  );
}
