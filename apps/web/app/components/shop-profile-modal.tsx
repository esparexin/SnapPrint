'use client';

import React, { useState } from 'react';
import { Studio } from '@snapprint/contracts';
import { validateOptionalIndianMobile } from '../../src/mobile-validator';
import { updateStudioProfile } from '../../src/workspace-client';
import { useAutoDismiss } from '../hooks/use-auto-dismiss';
import { ModalSheetShell } from './modal-sheet-shell';
import { getNoticeBoxStyle } from './operator-portal-styles';
import {
  DEFAULT_PRINTS_ALLOWED,
  PrintsAllowedField,
  validatePrintsAllowedInput,
} from './prints-allowed-field';
import { ShopProfileFields } from './shop-profile-fields';
import { ShopProfileModalFooter } from './shop-profile-modal-footer';
import { ShopProfileModalHeader } from './shop-profile-modal-header';

interface ShopProfileModalProps {
  studioId: string;
  studio: Studio;
  onClose: () => void;
  onUpdated: (updated: Studio) => void;
  inShell?: boolean;
}

export function ShopProfileModal({
  studioId,
  studio,
  onClose,
  onUpdated,
  inShell = false,
}: ShopProfileModalProps) {
  const [tagline, setTagline] = useState(studio.tagline || '');
  const [contactPhone, setContactPhone] = useState(studio.settings?.contactPhone || '');
  const [address, setAddress] = useState(studio.address || '');
  const hasExplicitLimit = studio.capabilities?.autoPrintMaxPages !== undefined;
  const [limitEnabled, setLimitEnabled] = useState(
    hasExplicitLimit ? studio.capabilities?.isAutoPrintEnabled !== false : false
  );
  const [maxPrints, setMaxPrints] = useState(
    String(studio.capabilities?.autoPrintMaxPages ?? DEFAULT_PRINTS_ALLOWED)
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useAutoDismiss(savedNotice, () => setSavedNotice(false));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedNotice(false);
    const phoneError = validateOptionalIndianMobile(contactPhone);
    if (phoneError) {
      setError(phoneError);
      setSaving(false);
      return;
    }
    const limitCheck = validatePrintsAllowedInput(limitEnabled, maxPrints);
    if (!limitCheck.valid) {
      setError(limitCheck.error);
      setSaving(false);
      return;
    }
    try {
      const res = await updateStudioProfile(studioId, {
        tagline: tagline.trim(),
        contactPhone: contactPhone.trim(),
        address: address.trim(),
        isAutoPrintEnabled: limitEnabled,
        ...(limitCheck.limit !== undefined ? { autoPrintMaxPages: limitCheck.limit } : {}),
      });
      onUpdated(res.studio);
      if (inShell) setSavedNotice(true);
      else onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update shop profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheetShell
      onClose={onClose}
      titleId="profile-modal-title"
      maxWidth="500px"
      inShell={inShell}
      hideCloseButton={true}
      contentStyle={{ padding: inShell ? '20px' : '24px' }}
    >
      <ShopProfileModalHeader
        studioName={studio.name}
        studioSlug={studio.slug}
        onClose={inShell ? undefined : onClose}
      />

      {error && (
        <div role="alert" style={getNoticeBoxStyle('error')}>
          {error}
        </div>
      )}
      {savedNotice && (
        <div role="status" style={getNoticeBoxStyle('saved')}>
          ✓ Shop settings saved.
        </div>
      )}

      <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <ShopProfileFields
          tagline={tagline}
          setTagline={setTagline}
          contactPhone={contactPhone}
          setContactPhone={setContactPhone}
          address={address}
          setAddress={setAddress}
        />
        <PrintsAllowedField
          enabled={limitEnabled}
          value={maxPrints}
          onToggleEnabled={setLimitEnabled}
          onValueChange={setMaxPrints}
          inputId="shop-prints-allowed-input"
          boxStyle={{
            padding: '10px 12px',
            background: '#f8fafc',
            borderRadius: '6px',
            border: '1px solid #e2e8f0',
          }}
        />

        <ShopProfileModalFooter saving={saving} onClose={inShell ? undefined : onClose} />
      </form>
    </ModalSheetShell>
  );
}
