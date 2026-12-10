'use client';

import React, { MutableRefObject, useRef } from 'react';
import { Studio } from '@snapprint/contracts';
import type { NavGuardFn } from '../hooks/use-unsaved-changes-guard';
import { ModalSheetShell } from './modal-sheet-shell';
import { ShopProfileSection } from './shop-profile-section';

interface ShopProfileModalProps {
  studioId: string;
  studio: Studio;
  onClose: () => void;
  onUpdated: (updated: Studio) => void;
  inShell?: boolean;
  navGuardRef?: MutableRefObject<NavGuardFn | null>;
}

export function ShopProfileModal({
  studioId,
  studio,
  onClose,
  onUpdated,
  inShell = false,
  navGuardRef,
}: ShopProfileModalProps) {
  const closeHandlerRef = useRef<(() => void) | null>(null);
  const handleShellClose = () => (closeHandlerRef.current ? closeHandlerRef.current() : onClose());

  return (
    <ModalSheetShell
      onClose={handleShellClose}
      titleId="profile-modal-title"
      maxWidth="500px"
      inShell={inShell}
      hideCloseButton
      contentStyle={{ padding: inShell ? '20px' : '24px' }}
    >
      <ShopProfileSection
        studioId={studioId}
        studio={studio}
        onClose={onClose}
        onUpdated={onUpdated}
        inShell={inShell}
        navGuardRef={navGuardRef}
        closeHandlerRef={closeHandlerRef}
      />
    </ModalSheetShell>
  );
}
