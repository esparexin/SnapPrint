'use client';

import React, { MutableRefObject } from 'react';
import { Studio } from '@snapprint/contracts';
import { useRazorpaySettingsForm } from '../hooks/use-razorpay-settings-form';
import {
  type NavGuardFn,
  useRegisterNavGuard,
  useUnsavedChangesGuard,
} from '../hooks/use-unsaved-changes-guard';
import { FormAlert } from './form';
import { ModalSheetShell } from './modal-sheet-shell';
import { ShopPaymentMethodSelector } from './shop-payment-method-selector';
import { ShopPaymentModalHeader } from './shop-payment-modal-header';
import { ShopRazorpayForm } from './shop-razorpay-form';
import { UnsavedChangesModal } from './unsaved-changes-modal';

interface ShopPaymentModalProps {
  studioId: string;
  studio: Studio;
  onClose: () => void;
  onUpdated: (updated: Studio) => void;
  inShell?: boolean;
  navGuardRef?: MutableRefObject<NavGuardFn | null>;
}

export function ShopPaymentModal({
  studioId,
  studio,
  onClose,
  onUpdated,
  inShell = false,
  navGuardRef,
}: ShopPaymentModalProps) {
  const form = useRazorpaySettingsForm({
    studioId,
    studio,
    onStudioSynced: (updated) => onUpdated(updated),
  });
  const guard = useUnsavedChangesGuard({
    isDirty: form.hasUnsavedChanges,
    onDiscard: form.resetDraft,
    saveTrigger: form.saveAllChanges,
  });
  useRegisterNavGuard(navGuardRef, guard.guardNavigation);
  const guardedClose = () => guard.guardNavigation(onClose);

  const isVerifyAction = form.hasCredentialChanges || !form.isConfirmed;
  const submitLabel = isVerifyAction
    ? form.saving
      ? 'Verifying & Saving...'
      : 'Verify & Save'
    : form.saving
      ? 'Saving...'
      : 'Save Changes';
  const submitDisabled = form.saving;

  return (
    <>
      <ModalSheetShell
        onClose={guardedClose}
        titleId="payment-modal-title"
        maxWidth="520px"
        inShell={inShell}
        hideCloseButton
        contentStyle={{
          padding: 0,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <ShopPaymentModalHeader
          studioName={studio.name}
          studioSlug={studio.slug}
          onClose={inShell ? undefined : guardedClose}
        />
        <div style={{ padding: '20px', overflowY: inShell ? 'visible' : 'auto' }}>
          <FormAlert
            variant={form.notice?.kind === 'saved' ? 'success' : 'error'}
            message={form.notice?.text ?? null}
            style={{ marginBottom: '12px' }}
          />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!submitDisabled) void form.saveAllChanges();
            }}
            style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}
          >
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
              verifySuccess={null}
              submitLabel={submitLabel}
              submitDisabled={submitDisabled}
              onKeyIdChange={form.setKeyId}
              onKeySecretChange={form.setKeySecret}
              onVerifyAndSave={form.verifyAndSave}
              onPrimaryAction={() => void form.saveAllChanges()}
              onError={(msg) => form.setNotice(msg ? { kind: 'error', text: msg } : null)}
            />
          </form>
        </div>
      </ModalSheetShell>
      <UnsavedChangesModal {...guard.modalProps} isNested={!inShell} />
    </>
  );
}
