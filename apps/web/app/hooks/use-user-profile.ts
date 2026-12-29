'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { User } from '@snapprint/contracts';
import { extractIndianMobileDigits } from '@snapprint/domain';
import { AuthApiError } from '../../src/auth-client';
import {
  type FieldErrorMap,
  extractFormApiError,
  focusFirstInvalidField,
} from '../../src/form-validation';
import { closeUserAccount, updateUserProfile } from '../../src/user-profile-client';
import {
  type UserProfileFieldKey,
  validateUserProfileFields,
} from '../../src/user-profile-validation';
import { useAutoDismiss } from './use-auto-dismiss';

export interface UseUserProfileProps {
  user: User;
  onSuccess?: (updated: User) => void;
}

const PROFILE_FIELD_ORDER: readonly UserProfileFieldKey[] = ['name', 'phone'];

export function useUserProfile({ user, onSuccess }: UseUserProfileProps) {
  const initial = useMemo(
    () => ({
      name: user.name,
      phone: user.phone ? (extractIndianMobileDigits(user.phone) ?? user.phone) : '',
    }),
    [user]
  );

  const [name, setNameState] = useState(initial.name);
  const [phone, setPhoneState] = useState(initial.phone);
  const [fieldErrors, setFieldErrors] = useState<FieldErrorMap<UserProfileFieldKey>>({});
  const [saving, setSaving] = useState(false);
  const [closing, setClosing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [closeError, setCloseError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const [showCloseModal, setShowCloseModal] = useState(false);
  const nameRef = useRef<HTMLInputElement | null>(null);
  const phoneRef = useRef<HTMLInputElement | null>(null);
  const fieldRefs = { name: nameRef, phone: phoneRef };

  useAutoDismiss(successNotice, () => setSuccessNotice(null));

  const hasUnsavedChanges = name !== initial.name || phone !== initial.phone;
  const isDirtyRef = useRef(false);
  isDirtyRef.current = hasUnsavedChanges;

  const setName = (next: string) => {
    setNameState(next);
    setFieldErrors((prev) => (prev.name ? { ...prev, name: undefined } : prev));
  };

  const setPhone = (next: string) => {
    setPhoneState(next);
    setFieldErrors((prev) => (prev.phone ? { ...prev, phone: undefined } : prev));
  };

  const resetDraft = () => {
    setNameState(initial.name);
    setPhoneState(initial.phone);
    setFieldErrors({});
    setError(null);
  };

  useEffect(() => {
    if (!isDirtyRef.current) resetDraft();
  }, [initial]);

  const persistProfile = async (): Promise<boolean> => {
    setError(null);
    setSuccessNotice(null);
    const check = validateUserProfileFields({ name, phone });
    if (!check.ok) {
      setFieldErrors(check.fieldErrors);
      setError(check.formError);
      focusFirstInvalidField(PROFILE_FIELD_ORDER, check.fieldErrors, fieldRefs);
      return false;
    }
    setFieldErrors({});
    setSaving(true);
    try {
      const updated = await updateUserProfile(check.payload);
      setSuccessNotice('Profile updated successfully.');
      onSuccess?.(updated);
      return true;
    } catch (err: unknown) {
      const mapped = extractFormApiError<UserProfileFieldKey>(err, 'Failed to update profile.', {
        fieldMap: { name: 'name', phone: 'phone' },
      });
      if (Object.keys(mapped.fieldErrors).length > 0) {
        setFieldErrors(mapped.fieldErrors);
        focusFirstInvalidField(PROFILE_FIELD_ORDER, mapped.fieldErrors, fieldRefs);
      }
      setError(mapped.formError);
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleCloseAccount = async (confirmPhrase: 'CLOSE MY ACCOUNT', reason?: string) => {
    setCloseError(null);
    setClosing(true);
    try {
      await closeUserAccount({ confirmPhrase, reason });
      if (typeof window !== 'undefined') window.location.replace('/');
    } catch (err: unknown) {
      setCloseError(err instanceof AuthApiError ? err.message : 'Account closure failed.');
      setClosing(false);
    }
  };

  return {
    name,
    setName,
    email: user.email,
    phone,
    setPhone,
    fieldErrors,
    fieldRefs,
    saving,
    closing,
    error,
    closeError,
    successNotice,
    showCloseModal,
    hasUnsavedChanges,
    resetDraft,
    persistProfile,
    setShowCloseModal: (open: boolean) => (open && setCloseError(null), setShowCloseModal(open)),
    handleSubmit: (e: React.FormEvent) => (e.preventDefault(), void persistProfile()),
    handleCloseAccount,
  };
}
