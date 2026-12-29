'use client';

import React, { useState } from 'react';
import { StudioApiError, verifyStudioRazorpay } from '../../src/studio-client';
import { TextInputField } from './form';

interface ShopRazorpayFormProps {
  studioId: string;
  isConfirmed: boolean;
  keyId: string;
  keySecret?: string;
  verifying?: boolean;
  verifySuccess?: string | null;
  hideSubmitButton?: boolean;
  submitLabel?: string;
  submitDisabled?: boolean;
  onKeyIdChange: (key: string) => void;
  onKeySecretChange?: (secret: string) => void;
  onVerifyAndSave?: () => Promise<boolean>;
  onPrimaryAction?: () => void;
  onVerificationSuccess?: (msg: string) => void;
  onError: (err: string | null) => void;
}

export function ShopRazorpayForm({
  studioId,
  isConfirmed,
  keyId,
  keySecret: controlledSecret,
  verifying: controlledVerifying,
  verifySuccess: controlledVerifySuccess,
  hideSubmitButton = false,
  submitLabel,
  submitDisabled,
  onKeyIdChange,
  onKeySecretChange,
  onVerifyAndSave,
  onPrimaryAction,
  onVerificationSuccess,
  onError,
}: ShopRazorpayFormProps) {
  const [internalSecret, setInternalSecret] = useState('');
  const [internalVerifying, setInternalVerifying] = useState(false);
  const [internalSuccess, setInternalSuccess] = useState<string | null>(null);

  const keySecret = controlledSecret ?? internalSecret;
  const setKeySecret = onKeySecretChange ?? setInternalSecret;
  const verifying = controlledVerifying ?? internalVerifying;
  const verifySuccess =
    controlledVerifySuccess !== undefined ? controlledVerifySuccess : internalSuccess;

  const handleVerify = async () => {
    if (onVerifyAndSave) {
      await onVerifyAndSave();
      return;
    }
    onError(null);
    setInternalSuccess(null);
    if (!keyId.trim() || !keySecret.trim()) {
      onError('Please provide both Razorpay Key ID and Secret.');
      return;
    }
    setInternalVerifying(true);
    try {
      const res = await verifyStudioRazorpay(studioId, {
        keyId: keyId.trim(),
        keySecret: keySecret.trim(),
      });
      if (res.isConfirmed) {
        setInternalSuccess('✓ Razorpay gateway verified and saved. Online payments are enabled.');
        setKeySecret('');
        onVerificationSuccess?.(res.message);
      }
    } catch (err) {
      onError(err instanceof StudioApiError ? err.message : 'Gateway handshake failed.');
    } finally {
      setInternalVerifying(false);
    }
  };

  return (
    <div className={`rzp-card ${isConfirmed ? 'rzp-card--confirmed' : ''}`}>
      <div className="rzp-header">
        <h3 className="rzp-title">Online Payment via Razorpay</h3>
        <span className={`rzp-badge ${isConfirmed ? 'rzp-badge--confirmed' : ''}`}>
          {isConfirmed ? '✓ Verified & Saved' : 'Optional — Not Configured'}
        </span>
      </div>
      <p className="rzp-description">
        {isConfirmed
          ? 'Your Razorpay credentials are verified. Leave Secret blank unless updating keys.'
          : 'Optional during onboarding. Configure and verify Razorpay to accept online payments.'}
      </p>
      <div>
        <div className="rzp-grid">
          <TextInputField
            id="rzp-key"
            type="text"
            label="Razorpay Key ID"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="next"
            value={keyId}
            onChange={(e) => onKeyIdChange(e.target.value)}
            placeholder="rzp_test_..."
            inputClassName="rzp-input"
            wrapperClassName="rzp-field"
          />
          <TextInputField
            id="rzp-secret"
            type="password"
            label="Razorpay Key Secret"
            autoComplete="off"
            enterKeyHint="done"
            value={keySecret}
            onChange={(e) => setKeySecret(e.target.value)}
            placeholder={isConfirmed ? 'Leave blank to keep saved secret' : '••••••••••••'}
            inputClassName="rzp-input"
            wrapperClassName="rzp-field"
          />
        </div>
        {!hideSubmitButton && (
          <button
            type="button"
            onClick={() => (onPrimaryAction ? onPrimaryAction() : void handleVerify())}
            disabled={submitDisabled ?? (verifying || !keyId.trim() || !keySecret.trim())}
            className="rzp-verify-btn"
          >
            {submitLabel ?? (verifying ? 'Verifying & Saving...' : 'Verify & Save')}
          </button>
        )}
      </div>
      {verifySuccess && <p className="rzp-success">{verifySuccess}</p>}
    </div>
  );
}
