'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Studio } from '@snapprint/contracts';
import { validateOptionalIndianMobile } from '../../src/mobile-validator';
import { updateStudioProfile } from '../../src/workspace-client';
import {
  DEFAULT_PRINTS_ALLOWED,
  validatePrintsAllowedInput,
} from '../components/prints-allowed-field';
import { useAutoDismiss } from './use-auto-dismiss';

export function useShopProfileForm({
  studioId,
  studio,
  inShell,
  onUpdated,
  onClose,
}: {
  studioId: string;
  studio: Studio;
  inShell: boolean;
  onUpdated: (updated: Studio) => void;
  onClose: () => void;
}) {
  const initial = useMemo(() => {
    const hasExplicitLimit = studio.capabilities?.autoPrintMaxPages !== undefined;
    return {
      tagline: studio.tagline || '',
      contactPhone: studio.settings?.contactPhone || '',
      address: studio.address || '',
      limitEnabled: hasExplicitLimit ? studio.capabilities?.isAutoPrintEnabled !== false : false,
      maxPrints: String(studio.capabilities?.autoPrintMaxPages ?? DEFAULT_PRINTS_ALLOWED),
    };
  }, [studio]);

  const [tagline, setTagline] = useState(initial.tagline);
  const [contactPhone, setContactPhone] = useState(initial.contactPhone);
  const [address, setAddress] = useState(initial.address);
  const [limitEnabled, setLimitEnabled] = useState(initial.limitEnabled);
  const [maxPrints, setMaxPrints] = useState(initial.maxPrints);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useAutoDismiss(savedNotice, () => setSavedNotice(false));

  const hasUnsavedChanges =
    tagline !== initial.tagline ||
    contactPhone !== initial.contactPhone ||
    address !== initial.address ||
    limitEnabled !== initial.limitEnabled ||
    (limitEnabled && maxPrints.trim() !== initial.maxPrints.trim());

  const isDirtyRef = useRef(false);
  isDirtyRef.current = hasUnsavedChanges;

  useEffect(() => {
    if (!isDirtyRef.current) {
      setTagline(initial.tagline);
      setContactPhone(initial.contactPhone);
      setAddress(initial.address);
      setLimitEnabled(initial.limitEnabled);
      setMaxPrints(initial.maxPrints);
    }
  }, [initial]);

  const resetDraft = () => {
    setTagline(initial.tagline);
    setContactPhone(initial.contactPhone);
    setAddress(initial.address);
    setLimitEnabled(initial.limitEnabled);
    setMaxPrints(initial.maxPrints);
    setError(null);
  };

  const persistProfile = async (closeIfModal: boolean): Promise<boolean> => {
    setSaving(true);
    setError(null);
    setSavedNotice(false);
    const phoneError = validateOptionalIndianMobile(contactPhone);
    if (phoneError) {
      setError(phoneError);
      setSaving(false);
      return false;
    }
    const limitCheck = validatePrintsAllowedInput(limitEnabled, maxPrints);
    if (!limitCheck.valid) {
      setError(limitCheck.error);
      setSaving(false);
      return false;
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
      else if (closeIfModal) onClose();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update shop profile');
      return false;
    } finally {
      setSaving(false);
    }
  };

  return {
    tagline,
    setTagline,
    contactPhone,
    setContactPhone,
    address,
    setAddress,
    limitEnabled,
    setLimitEnabled,
    maxPrints,
    setMaxPrints,
    saving,
    error,
    savedNotice,
    hasUnsavedChanges,
    resetDraft,
    persistProfile,
  };
}
