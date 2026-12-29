'use client';

import React, { MutableRefObject } from 'react';
import { ShopPaymentSettings, StudioSettings } from '@snapprint/contracts';
import { StudioOnboardingProfile } from '../../src/studio-client';
import { useRazorpaySettingsForm } from '../hooks/use-razorpay-settings-form';
import {
  type NavGuardFn,
  useRegisterNavGuard,
  useUnsavedChangesGuard,
} from '../hooks/use-unsaved-changes-guard';
import { FormAlert } from './form';
import { wizardBackBtnStyle, wizardNextBtnStyle } from './operator-portal-styles';
import { ShopPaymentMethodSelector } from './shop-payment-method-selector';
import { ShopRazorpayForm } from './shop-razorpay-form';
import { UnsavedChangesModal } from './unsaved-changes-modal';

interface ShopPaymentStepProps {
  studioId: string;
  initialPayment?: ShopPaymentSettings;
  initialSettings?: Partial<StudioSettings>;
  inShell?: boolean;
  navGuardRef?: MutableRefObject<NavGuardFn | null>;
  onSuccess: (updatedStudio: StudioOnboardingProfile) => void;
  onBack: () => void;
}

export function ShopPaymentStep({
  studioId,
  initialPayment,
  initialSettings,
  inShell = false,
  navGuardRef,
  onSuccess,
  onBack,
}: ShopPaymentStepProps) {
  const form = useRazorpaySettingsForm({
    studioId,
    initialKeyId: initialPayment?.razorpayKeyId,
    initialConfirmed: initialPayment?.isRazorpayConfirmed,
    initialPayment,
    initialSettings,
  });

  const guard = useUnsavedChangesGuard({
    isDirty: form.hasUnsavedChanges,
    onDiscard: form.resetDraft,
    saveTrigger: form.saveAllChanges,
  });
  useRegisterNavGuard(navGuardRef, guard.guardNavigation);

  const isVerifyAction = form.hasCredentialChanges;
  const primaryLabel = isVerifyAction
    ? form.saving
      ? 'Verifying & Saving...'
      : 'Verify & Save'
    : !form.isConfirmed
      ? form.saving
        ? 'Saving...'
        : 'Save & Continue'
      : form.saving
        ? 'Saving...'
        : 'Save Changes';

  const primaryDisabled = form.saving;

  const handlePrimaryClick = async () => {
    if (isVerifyAction) {
      await form.verifyAndSave();
      return;
    }
    const updated = await form.saveModeChanges();
    if (updated) onSuccess(updated);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <ShopPaymentMethodSelector
        mode={form.selectedMode}
        isRazorpayConfirmed={form.isConfirmed}
        disabled={form.saving}
        onChange={form.setSelectedMode}
      />
      <ShopRazorpayForm
        studioId={studioId}
        isConfirmed={form.isConfirmed}
        keyId={form.keyId}
        keySecret={form.keySecret}
        keyIdError={form.fieldErrors.keyId}
        keySecretError={form.fieldErrors.keySecret}
        keyIdRef={form.fieldRefs.keyId}
        keySecretRef={form.fieldRefs.keySecret}
        verifying={form.saving}
        verifySuccess={form.notice?.kind === 'saved' ? form.notice.text : null}
        hideSubmitButton
        onKeyIdChange={form.setKeyId}
        onKeySecretChange={form.setKeySecret}
        onVerifyAndSave={form.verifyAndSave}
        onError={(msg) => form.setNotice(msg ? { kind: 'error', text: msg } : null)}
      />
      <FormAlert message={form.notice?.kind === 'error' ? form.notice.text : null} />
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.5rem' }}>
        <button type="button" onClick={onBack} style={wizardBackBtnStyle}>
          ← Back
        </button>
        <button
          type="button"
          onClick={() => void handlePrimaryClick()}
          disabled={primaryDisabled}
          style={wizardNextBtnStyle(primaryDisabled)}
        >
          {primaryLabel}
        </button>
      </div>
      <UnsavedChangesModal {...guard.modalProps} isNested={!inShell} />
    </div>
  );
}
