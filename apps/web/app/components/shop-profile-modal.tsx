'use client';

import React, { MutableRefObject } from 'react';
import { Studio } from '@snapprint/contracts';
import { useShopProfileForm } from '../hooks/use-shop-profile-form';
import {
  type NavGuardFn,
  useRegisterNavGuard,
  useUnsavedChangesGuard,
} from '../hooks/use-unsaved-changes-guard';
import { ModalSheetShell } from './modal-sheet-shell';
import { getNoticeBoxStyle } from './operator-portal-styles';
import { PrintsAllowedField } from './prints-allowed-field';
import { ShopProfileFields } from './shop-profile-fields';
import { ShopProfileModalFooter } from './shop-profile-modal-footer';
import { ShopProfileModalHeader } from './shop-profile-modal-header';
import { UnsavedChangesModal } from './unsaved-changes-modal';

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
  const form = useShopProfileForm({ studioId, studio, inShell, onUpdated, onClose });
  const guard = useUnsavedChangesGuard({
    isDirty: form.hasUnsavedChanges,
    onDiscard: form.resetDraft,
    saveTrigger: () => form.persistProfile(false),
  });
  useRegisterNavGuard(navGuardRef, guard.guardNavigation);
  const guardedClose = () => guard.guardNavigation(onClose);

  return (
    <>
      <ModalSheetShell
        onClose={guardedClose}
        titleId="profile-modal-title"
        maxWidth="500px"
        inShell={inShell}
        hideCloseButton
        contentStyle={{ padding: inShell ? '20px' : '24px' }}
      >
        <ShopProfileModalHeader
          studioName={studio.name}
          studioSlug={studio.slug}
          onClose={inShell ? undefined : guardedClose}
        />
        {form.error && (
          <div role="alert" style={getNoticeBoxStyle('error')}>
            {form.error}
          </div>
        )}
        {form.savedNotice && (
          <div role="status" style={getNoticeBoxStyle('saved')}>
            ✓ Shop settings saved.
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void form.persistProfile(true);
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}
        >
          <ShopProfileFields
            tagline={form.tagline}
            setTagline={form.setTagline}
            contactPhone={form.contactPhone}
            setContactPhone={form.setContactPhone}
            address={form.address}
            setAddress={form.setAddress}
          />
          <PrintsAllowedField
            enabled={form.limitEnabled}
            value={form.maxPrints}
            onToggleEnabled={form.setLimitEnabled}
            onValueChange={form.setMaxPrints}
            inputId="shop-prints-allowed-input"
            boxStyle={{
              padding: '10px 12px',
              background: '#f8fafc',
              borderRadius: '6px',
              border: '1px solid #e2e8f0',
            }}
          />
          <ShopProfileModalFooter
            saving={form.saving}
            onClose={inShell ? undefined : guardedClose}
          />
        </form>
      </ModalSheetShell>
      <UnsavedChangesModal {...guard.modalProps} isNested={!inShell} />
    </>
  );
}
