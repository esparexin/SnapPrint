'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Studio } from '@snapprint/contracts';
import { validateOptionalIndianMobile } from '@snapprint/domain';
import { type FieldErrorMap, focusFirstInvalidField } from '../../src/form-validation';
import {
  extractShopProfileApiError,
  SHOP_PROFILE_FIELD_ORDER,
  type ShopProfileFieldKey,
  validateShopProfileDraft,
} from '../../src/shop-profile-validation';
import { updateStudioProfile } from '../../src/workspace-client';
import { DEFAULT_PRINTS_ALLOWED } from '../components/prints-allowed-field';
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
      contactPhone: studio.settings?.contactPhone || '',
      address: studio.address || '',
      limitEnabled: hasExplicitLimit ? studio.capabilities?.isAutoPrintEnabled !== false : false,
      maxPrints: String(studio.capabilities?.autoPrintMaxPages ?? DEFAULT_PRINTS_ALLOWED),
    };
  }, [studio]);

  const [contactPhone, setContactPhoneState] = useState(initial.contactPhone);
  const [address, setAddressState] = useState(initial.address);
  const [limitEnabled, setLimitEnabledState] = useState(initial.limitEnabled);
  const [maxPrints, setMaxPrintsState] = useState(initial.maxPrints);
  const [fieldErrors, setFieldErrors] = useState<FieldErrorMap<ShopProfileFieldKey>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const fieldRefs = {
    contactPhone: useRef<HTMLInputElement | null>(null),
    address: useRef<HTMLInputElement | null>(null),
    autoPrintMaxPages: useRef<HTMLInputElement | null>(null),
  };

  useAutoDismiss(savedNotice, () => setSavedNotice(false));

  const hasUnsavedChanges =
    contactPhone !== initial.contactPhone ||
    address !== initial.address ||
    limitEnabled !== initial.limitEnabled ||
    (limitEnabled && maxPrints.trim() !== initial.maxPrints.trim());

  const isDirtyRef = useRef(false);
  isDirtyRef.current = hasUnsavedChanges;
  const clearField = (key: ShopProfileFieldKey) =>
    setFieldErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));

  const resetDraft = () => {
    setContactPhoneState(initial.contactPhone);
    setAddressState(initial.address);
    setLimitEnabledState(initial.limitEnabled);
    setMaxPrintsState(initial.maxPrints);
    setFieldErrors({});
    setError(null);
  };

  useEffect(() => {
    if (!isDirtyRef.current) resetDraft();
  }, [initial]);

  const persistProfile = async (closeIfModal: boolean): Promise<boolean> => {
    setError(null);
    setSavedNotice(false);
    const check = validateShopProfileDraft({ contactPhone, limitEnabled, maxPrints });
    if (Object.keys(check.fieldErrors).length > 0) {
      setFieldErrors(check.fieldErrors);
      focusFirstInvalidField(SHOP_PROFILE_FIELD_ORDER, check.fieldErrors, fieldRefs);
      return false;
    }

    setFieldErrors({});
    setSaving(true);
    try {
      const res = await updateStudioProfile(studioId, {
        contactPhone: contactPhone.trim(),
        address: address.trim(),
        isAutoPrintEnabled: limitEnabled,
        ...(check.limit !== undefined ? { autoPrintMaxPages: check.limit } : {}),
      });
      onUpdated(res.studio);
      if (inShell) setSavedNotice(true);
      else if (closeIfModal) onClose();
      return true;
    } catch (err) {
      const mapped = extractShopProfileApiError(err);
      if (Object.keys(mapped.fieldErrors).length > 0) {
        setFieldErrors(mapped.fieldErrors);
        focusFirstInvalidField(SHOP_PROFILE_FIELD_ORDER, mapped.fieldErrors, fieldRefs);
      }
      setError(mapped.formError);
      return false;
    } finally {
      setSaving(false);
    }
  };

  return {
    contactPhone,
    setContactPhone: (v: string) => (setContactPhoneState(v), clearField('contactPhone')),
    onPhoneBlur: () => {
      const msg = validateOptionalIndianMobile(contactPhone);
      setFieldErrors((p) => ({ ...p, contactPhone: msg || undefined }));
    },
    address,
    setAddress: (v: string) => (setAddressState(v), clearField('address')),
    limitEnabled,
    setLimitEnabled: (v: boolean) => (setLimitEnabledState(v), clearField('autoPrintMaxPages')),
    maxPrints,
    setMaxPrints: (v: string) => (setMaxPrintsState(v), clearField('autoPrintMaxPages')),
    fieldErrors,
    fieldRefs,
    saving,
    error,
    savedNotice,
    hasUnsavedChanges,
    resetDraft,
    persistProfile,
  };
}
