'use client';

import React, { MutableRefObject, useRef } from 'react';
import { User } from '@snapprint/contracts';
import type { NavGuardFn } from '../hooks/use-unsaved-changes-guard';
import { ModalSheetShell } from './modal-sheet-shell';
import { UserProfileSection } from './user-profile-section';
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
  const closeHandlerRef = useRef<(() => void) | null>(null);
  const handleShellClose = () => (closeHandlerRef.current ? closeHandlerRef.current() : onClose());

  return (
    <ModalSheetShell
      isOpen={isOpen}
      onClose={handleShellClose}
      titleId="user-profile-modal-title"
      maxWidth="560px"
      inShell={inShell}
      hideCloseButton={inShell}
    >
      <div style={inShell ? profileStyles.container : undefined}>
        <UserProfileSection
          user={user}
          onClose={onClose}
          onUserUpdated={onUserUpdated}
          onEmailChanged={onEmailChanged}
          allowAccountClosure={allowAccountClosure}
          inShell={inShell}
          navGuardRef={navGuardRef}
          closeHandlerRef={closeHandlerRef}
        />
      </div>
    </ModalSheetShell>
  );
}
