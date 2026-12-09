'use client';

import React, { MutableRefObject } from 'react';
import { User } from '@snapprint/contracts';
import { useEmailChange } from '../hooks/use-email-change';
import {
  type NavGuardFn,
  useRegisterNavGuard,
  useUnsavedChangesGuard,
} from '../hooks/use-unsaved-changes-guard';
import { useUserProfile } from '../hooks/use-user-profile';
import { EmailChangeFlow } from './email-change-flow';
import { ModalSheetShell } from './modal-sheet-shell';
import { UnsavedChangesModal } from './unsaved-changes-modal';
import { UserAccountCloseModal } from './user-account-close-modal';
import { UserProfileFields } from './user-profile-fields';
import { profileStyles } from './user-profile-styles';

export interface UserProfileModalProps {
  isOpen?: boolean;
  user: User;
  onClose: () => void;
  onUserUpdated: (user: User) => void;
  onEmailChanged?: () => void;
  allowAccountClosure?: boolean;
  inShell?: boolean;
  navGuardRef?: MutableRefObject<NavGuardFn | null>;
}

export function UserProfileModal({
  isOpen = true,
  user,
  onClose,
  onUserUpdated,
  onEmailChanged,
  allowAccountClosure = true,
  inShell = false,
  navGuardRef,
}: UserProfileModalProps) {
  const p = useUserProfile({ user, onSuccess: onUserUpdated });
  const ec = useEmailChange(user.email);
  const inEmailChange = ec.step !== 'idle';
  const guard = useUnsavedChangesGuard({
    isDirty: !inEmailChange && p.hasUnsavedChanges,
    onDiscard: p.resetDraft,
    saveTrigger: p.persistProfile,
  });
  useRegisterNavGuard(navGuardRef, guard.guardNavigation);

  const handleReAuth = () =>
    onEmailChanged
      ? onEmailChanged()
      : typeof window !== 'undefined' && window.location.replace('/portal');

  const handleCloseModal = () => {
    if (ec.step === 'completed') return handleReAuth();
    if (inEmailChange) return void ec.cancel(), onClose();
    guard.guardNavigation(onClose);
  };

  return (
    <>
      <ModalSheetShell
        isOpen={isOpen}
        onClose={handleCloseModal}
        titleId="user-profile-modal-title"
        maxWidth="560px"
        inShell={inShell}
        hideCloseButton={inShell}
      >
        <div style={profileStyles.container}>
          <div style={profileStyles.headerRow}>
            <h2 id="user-profile-modal-title" style={profileStyles.title}>
              {inEmailChange ? 'Change Login Email' : 'My Profile & Account Settings'}
            </h2>
          </div>
          {!inEmailChange && (ec.error || p.error) && (
            <div role="alert" style={profileStyles.errorBox}>
              {ec.error || p.error}
            </div>
          )}
          {!inEmailChange && p.successNotice && (
            <div role="status" style={profileStyles.successBox}>
              {p.successNotice}
            </div>
          )}
          {inEmailChange ? (
            <EmailChangeFlow
              {...ec}
              onResendCurrent={() => void ec.start()}
              onVerifyCurrent={ec.verifyCurrent}
              onSubmitNewEmail={ec.sendNewOtp}
              onResendNew={() => void ec.sendNewOtp()}
              onConfirmNew={ec.confirm}
              onCancel={() => void ec.cancel()}
              onReAuthenticate={handleReAuth}
            />
          ) : (
            <form onSubmit={p.handleSubmit}>
              <UserProfileFields
                {...p}
                saving={p.saving || ec.submitting}
                allowAccountClosure={allowAccountClosure}
                onStartEmailChange={() => guard.guardNavigation(() => void ec.start())}
                onOpenCloseModal={() => p.setShowCloseModal(true)}
              />
              <div style={profileStyles.footerRow}>
                {!inShell && (
                  <button
                    type="button"
                    onClick={handleCloseModal}
                    disabled={p.saving}
                    style={profileStyles.cancelBtn}
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  disabled={p.saving}
                  style={{ ...profileStyles.saveBtn, cursor: p.saving ? 'not-allowed' : 'pointer' }}
                >
                  {p.saving ? 'Saving...' : 'Save Profile'}
                </button>
              </div>
            </form>
          )}
        </div>
      </ModalSheetShell>
      {allowAccountClosure && (
        <UserAccountCloseModal
          isOpen={p.showCloseModal}
          closing={p.closing}
          error={p.closeError}
          isNested={!inShell}
          onClose={() => p.setShowCloseModal(false)}
          onConfirm={p.handleCloseAccount}
        />
      )}
      <UnsavedChangesModal {...guard.modalProps} isNested={!inShell} />
    </>
  );
}
