'use client';

import React, { MutableRefObject } from 'react';
import { StudioOnboardingProfile } from '../../src/studio-client';
import type { NavGuardFn } from '../hooks/use-unsaved-changes-guard';
import { ModalSheetShell } from './modal-sheet-shell';
import { ShopSetupWizard } from './shop-setup-wizard';

export interface SetupWizardModalProps {
  studioId?: string;
  onComplete: (saved: StudioOnboardingProfile | null) => void;
  onStudioCreated?: (saved: StudioOnboardingProfile) => void;
  onClose: () => void;
  inShell?: boolean;
  navGuardRef?: MutableRefObject<NavGuardFn | null>;
}

export function SetupWizardModal({
  studioId,
  onComplete,
  onStudioCreated,
  onClose,
  inShell = false,
  navGuardRef,
}: SetupWizardModalProps) {
  const guardedClose = navGuardRef
    ? () => (navGuardRef.current ? navGuardRef.current(onClose) : onClose())
    : onClose;

  return (
    <ModalSheetShell
      onClose={guardedClose}
      titleId="wizard-title"
      maxWidth="620px"
      enableSwipeDown={false}
      hideCloseButton={true}
      inShell={inShell}
      contentStyle={{ width: '100%', display: 'flex', flexDirection: 'column' }}
    >
      <ShopSetupWizard
        initialStudio={studioId ? { id: studioId } : undefined}
        onStudioCreated={onStudioCreated}
        onComplete={onComplete}
        onCancel={inShell ? undefined : onClose}
        inShell={inShell}
        navGuardRef={navGuardRef}
      />
    </ModalSheetShell>
  );
}
