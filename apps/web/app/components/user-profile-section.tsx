'use client';

import React, { MutableRefObject, useImperativeHandle } from 'react';
import { User } from '@snapprint/contracts';
import { useEmailChange } from '../hooks/use-email-change';
import {
  type NavGuardFn,
  useRegisterNavGuard,
  useUnsavedChangesGuard,
} from '../hooks/use-unsaved-changes-guard';
import { useUserProfile } from '../hooks/use-user-profile';
import { EmailChangeFlow } from './email-change-flow';
import { UnsavedChangesModal } from './unsaved-changes-modal';
import { UserAccountCloseModal } from './user-account-close-modal';
import { UserProfileFields } from './user-profile-fields';
import { profileStyles } from './user-profile-styles';

export interface UserProfileSectionProps {
  user: User;
  onClose: () => void;
  onUserUpdated: (user: User) => void;
  onEmailChanged?: () => void;
  allowAccountClosure?: boolean;
  inShell?: boolean;
  embedded?: boolean;
  navGuardRef?: MutableRefObject<NavGuardFn | null>;
  closeHandlerRef?: MutableRefObject<(() => void) | null>;
}

export function UserProfileSection({
  user,
  onClose,
  onUserUpdated,
  onEmailChanged,
  allowAccountClosure = true,
  inShell = false,
  embedded = false,
  navGuardRef,
  closeHandlerRef,
}: UserProfileSectionProps) {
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

  const handleCloseAction = () => {
    if (ec.step === 'completed') return handleReAuth();
    if (inEmailChange) return void ec.cancel(), onClose();
    guard.guardNavigation(onClose);
  };
  useImperativeHandle(closeHandlerRef, () => handleCloseAction);

  const formActions = (
    <div
      style={{
        ...profileStyles.footerRow,
        ...(!inShell ? { gridColumn: '1 / -1', justifySelf: 'end' } : {}),
      }}
    >
      {!inShell && (
        <button
          type="button"
          onClick={handleCloseAction}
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
  );

  return (
    <>
      {(!embedded || inEmailChange) && (
        <div style={profileStyles.headerRow}>
          <h2 id="user-profile-modal-title" style={profileStyles.title}>
            {inEmailChange ? 'Change Login Email' : 'My Profile & Account Settings'}
          </h2>
        </div>
      )}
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
        <form onSubmit={p.handleSubmit} noValidate>
          <UserProfileFields
            {...p}
            saving={p.saving || ec.submitting}
            allowAccountClosure={allowAccountClosure}
            onStartEmailChange={() => guard.guardNavigation(() => void ec.start())}
            onOpenCloseModal={() => p.setShowCloseModal(true)}
            formActions={formActions}
          />
        </form>
      )}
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
