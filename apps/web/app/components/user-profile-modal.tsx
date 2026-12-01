'use client';

import React from 'react';
import { User } from '@snapprint/contracts';
import { useUserProfile } from '../hooks/use-user-profile';
import { ModalSheetShell } from './modal-sheet-shell';
import { UserAccountCloseModal } from './user-account-close-modal';
import { UserProfileFields } from './user-profile-fields';
import { profileStyles } from './user-profile-styles';

export interface UserProfileModalProps {
  isOpen?: boolean;
  user: User;
  onClose: () => void;
  onUserUpdated: (user: User) => void;
  inShell?: boolean;
}

export function UserProfileModal({
  isOpen = true,
  user,
  onClose,
  onUserUpdated,
  inShell = false,
}: UserProfileModalProps) {
  const p = useUserProfile({ user, onSuccess: onUserUpdated });

  return (
    <>
      <ModalSheetShell
        isOpen={isOpen}
        onClose={onClose}
        titleId="user-profile-modal-title"
        maxWidth="560px"
        inShell={inShell}
        hideCloseButton={inShell}
      >
        <div style={profileStyles.container}>
          <div style={profileStyles.headerRow}>
            <h2 id="user-profile-modal-title" style={profileStyles.title}>
              My Profile & Account Settings
            </h2>
          </div>

          {p.error && (
            <div role="alert" style={profileStyles.errorBox}>
              {p.error}
            </div>
          )}

          {p.successNotice && (
            <div role="status" style={profileStyles.successBox}>
              {p.successNotice}
            </div>
          )}

          <form onSubmit={p.handleSubmit}>
            <UserProfileFields
              name={p.name}
              setName={p.setName}
              email={p.email}
              setEmail={p.setEmail}
              phone={p.phone}
              setPhone={p.setPhone}
              addressLine1={p.addressLine1}
              setAddressLine1={p.setAddressLine1}
              addressLine2={p.addressLine2}
              setAddressLine2={p.setAddressLine2}
              city={p.city}
              setCity={p.setCity}
              state={p.state}
              setState={p.setState}
              pincode={p.pincode}
              setPincode={p.setPincode}
              saving={p.saving}
              onOpenCloseModal={() => p.setShowCloseModal(true)}
            />

            <div style={profileStyles.footerRow}>
              {!inShell && (
                <button
                  type="button"
                  onClick={onClose}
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
        </div>
      </ModalSheetShell>

      <UserAccountCloseModal
        isOpen={p.showCloseModal}
        closing={p.closing}
        error={p.closeError}
        isNested={!inShell}
        onClose={() => p.setShowCloseModal(false)}
        onConfirm={p.handleCloseAccount}
      />
    </>
  );
}
