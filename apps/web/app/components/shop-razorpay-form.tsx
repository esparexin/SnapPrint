'use client';

import React, { useRef, useState } from 'react';
import { focusFirstInvalidField } from '../../src/form-validation';
import { validateRazorpayCredentialFields } from '../../src/razorpay-settings-helpers';
import { StudioApiError, verifyStudioRazorpay } from '../../src/studio-client';
import { TextInputField } from './form';

interface ShopRazorpayFormProps {
  studioId: string;
  isConfirmed: boolean;
  keyId: string;
  keySecret?: string;
  keyIdError?: string | null;
  keySecretError?: string | null;
  keyIdRef?: React.RefObject<HTMLInputElement | null>;
  keySecretRef?: React.RefObject<HTMLInputElement | null>;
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

export function ShopRazorpayForm(p: ShopRazorpayFormProps) {
  const [internalSecret, setInternalSecret] = useState('');
  const [internalVerifying, setInternalVerifying] = useState(false);
  const [internalSuccess, setInternalSuccess] = useState<string | null>(null);
  const [internalErrors, setInternalErrors] = useState<{ keyId?: string; keySecret?: string }>({});
  const fallbackKeyIdRef = useRef<HTMLInputElement | null>(null);
  const fallbackSecretRef = useRef<HTMLInputElement | null>(null);

  const keySecret = p.keySecret ?? internalSecret;
  const setKeySecret = p.onKeySecretChange ?? setInternalSecret;
  const verifying = p.verifying ?? internalVerifying;
  const verifySuccess = p.verifySuccess !== undefined ? p.verifySuccess : internalSuccess;
  const keyIdRef = p.keyIdRef ?? fallbackKeyIdRef;
  const secretRef = p.keySecretRef ?? fallbackSecretRef;

  const handleVerify = async () => {
    if (p.onVerifyAndSave) return void (await p.onVerifyAndSave());
    p.onError(null);
    setInternalSuccess(null);
    const errs = validateRazorpayCredentialFields(p.keyId, keySecret);
    if (errs.keyId || errs.keySecret) {
      setInternalErrors(errs);
      focusFirstInvalidField(['keyId', 'keySecret'], errs, {
        keyId: keyIdRef,
        keySecret: secretRef,
      });
      return;
    }
    setInternalErrors({});
    setInternalVerifying(true);
    try {
      const res = await verifyStudioRazorpay(p.studioId, {
        keyId: p.keyId.trim(),
        keySecret: keySecret.trim(),
      });
      if (res.isConfirmed) {
        setInternalSuccess('✓ Razorpay gateway verified and saved. Online payments are enabled.');
        setKeySecret('');
        p.onVerificationSuccess?.(res.message);
      }
    } catch (err) {
      p.onError(err instanceof StudioApiError ? err.message : 'Gateway handshake failed.');
    } finally {
      setInternalVerifying(false);
    }
  };

  return (
    <div className={`rzp-card ${p.isConfirmed ? 'rzp-card--confirmed' : ''}`}>
      <div className="rzp-header">
        <h3 className="rzp-title">Online Payment via Razorpay</h3>
        <span className={`rzp-badge ${p.isConfirmed ? 'rzp-badge--confirmed' : ''}`}>
          {p.isConfirmed ? '✓ Verified & Saved' : 'Optional — Not Configured'}
        </span>
      </div>
      <p className="rzp-description">
        {p.isConfirmed
          ? 'Your Razorpay credentials are verified. Leave Secret blank unless updating keys.'
          : 'Optional during onboarding. Configure and verify Razorpay to accept online payments.'}
      </p>
      <div className="rzp-grid">
        <TextInputField
          id="rzp-key"
          type="text"
          label="Razorpay Key ID"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="next"
          value={p.keyId}
          error={p.keyIdError ?? internalErrors.keyId}
          inputRef={keyIdRef}
          onChange={(e) => (
            p.onKeyIdChange(e.target.value),
            internalErrors.keyId && setInternalErrors((x) => ({ ...x, keyId: undefined }))
          )}
          placeholder="rzp_test_..."
          inputClassName="sp-control rzp-input"
          wrapperClassName="rzp-field"
        />
        <TextInputField
          id="rzp-secret"
          type="password"
          label="Razorpay Key Secret"
          autoComplete="off"
          enterKeyHint="done"
          value={keySecret}
          error={p.keySecretError ?? internalErrors.keySecret}
          inputRef={secretRef}
          onChange={(e) => (
            setKeySecret(e.target.value),
            internalErrors.keySecret && setInternalErrors((x) => ({ ...x, keySecret: undefined }))
          )}
          placeholder={p.isConfirmed ? 'Leave blank to keep saved secret' : '••••••••••••'}
          inputClassName="sp-control rzp-input"
          wrapperClassName="rzp-field"
        />
      </div>
      {!p.hideSubmitButton && (
        <button
          type="button"
          onClick={() => (p.onPrimaryAction ? p.onPrimaryAction() : void handleVerify())}
          disabled={p.submitDisabled ?? verifying}
          className="rzp-verify-btn"
        >
          {p.submitLabel ?? (verifying ? 'Verifying & Saving...' : 'Verify & Save')}
        </button>
      )}
      {verifySuccess && <p className="rzp-success">{verifySuccess}</p>}
    </div>
  );
}
