'use client';

import React, { MutableRefObject, useImperativeHandle } from 'react';
import { Studio } from '@snapprint/contracts';
import { shopCardStyle, shopPrefsCardStyle } from '../../src/profile-settings-styles';
import { useShopProfileForm } from '../hooks/use-shop-profile-form';
import {
  type NavGuardFn,
  useRegisterNavGuard,
  useUnsavedChangesGuard,
} from '../hooks/use-unsaved-changes-guard';
import { PrintsAllowedField } from './prints-allowed-field';
import { ShopProfileFields } from './shop-profile-fields';
import { ShopProfileModalFooter } from './shop-profile-modal-footer';
import { ShopProfileModalHeader } from './shop-profile-modal-header';
import { ShopProfileStatusBanners } from './shop-profile-status-banners';
import { UnsavedChangesModal } from './unsaved-changes-modal';

export interface ShopProfileSectionProps {
  studioId: string;
  studio: Studio;
  canManageStudio?: boolean;
  studioLoading?: boolean;
  studioError?: string | null;
  onRetryStudio?: () => void;
  onClose: () => void;
  onUpdated: (updated: Studio) => void;
  inShell?: boolean;
  embedded?: boolean;
  navGuardRef?: MutableRefObject<NavGuardFn | null>;
  closeHandlerRef?: MutableRefObject<(() => void) | null>;
}

const sectionHeadingStyle: React.CSSProperties = {
  fontSize: '0.9375rem',
  fontWeight: 700,
  margin: '0 0 10px',
  color: '#0f172a',
};

export function ShopProfileSection({
  studioId,
  studio,
  canManageStudio = true,
  studioLoading = false,
  studioError = null,
  onRetryStudio,
  onClose,
  onUpdated,
  inShell = false,
  embedded = false,
  navGuardRef,
  closeHandlerRef,
}: ShopProfileSectionProps) {
  const form = useShopProfileForm({ studioId, studio, inShell, onUpdated, onClose });
  const isBlocked = studioLoading || Boolean(studioError) || !canManageStudio;
  const guard = useUnsavedChangesGuard({
    isDirty: canManageStudio && form.hasUnsavedChanges,
    onDiscard: form.resetDraft,
    saveTrigger: () => form.persistProfile(false),
  });
  useRegisterNavGuard(navGuardRef, guard.guardNavigation);
  const guardedClose = () => guard.guardNavigation(onClose);
  useImperativeHandle(closeHandlerRef, () => guardedClose);

  return (
    <>
      {!embedded && (
        <ShopProfileModalHeader
          studioName={studio.name}
          studioSlug={studio.slug}
          onClose={inShell ? undefined : guardedClose}
        />
      )}
      <ShopProfileStatusBanners
        studioLoading={studioLoading}
        studioError={studioError}
        onRetryStudio={onRetryStudio}
        canManageStudio={canManageStudio}
        formError={form.error}
        savedNotice={form.savedNotice}
      />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!isBlocked) void form.persistProfile(true);
        }}
        noValidate
        style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}
      >
        <div style={shopCardStyle}>
          <h3 style={sectionHeadingStyle}>Shop Information</h3>
          <div className="portal-profile-grid-3">
            <ShopProfileFields
              studioName={studio.name}
              contactPhone={form.contactPhone}
              setContactPhone={form.setContactPhone}
              onPhoneBlur={form.onPhoneBlur}
              address={form.address}
              setAddress={form.setAddress}
              contactPhoneError={form.fieldErrors.contactPhone}
              addressError={form.fieldErrors.address}
              contactPhoneRef={form.fieldRefs.contactPhone}
              addressRef={form.fieldRefs.address}
              disabled={isBlocked}
            />
          </div>
        </div>
        <div style={shopPrefsCardStyle}>
          <h3 style={sectionHeadingStyle}>Order Preferences</h3>
          <PrintsAllowedField
            enabled={form.limitEnabled}
            value={form.maxPrints}
            error={form.fieldErrors.autoPrintMaxPages}
            inputRef={form.fieldRefs.autoPrintMaxPages}
            onToggleEnabled={form.setLimitEnabled}
            onValueChange={form.setMaxPrints}
            disabled={isBlocked}
            inputId="shop-prints-allowed-input"
          />
        </div>
        {canManageStudio && (
          <ShopProfileModalFooter
            saving={form.saving}
            disabled={studioLoading || Boolean(studioError)}
            onClose={inShell ? undefined : guardedClose}
          />
        )}
      </form>
      <UnsavedChangesModal {...guard.modalProps} isNested={!inShell} />
    </>
  );
}
