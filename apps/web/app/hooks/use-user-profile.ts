'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { User } from '@snapprint/contracts';
import { extractIndianMobileDigits } from '@snapprint/domain';
import { AuthApiError } from '../../src/auth-client';
import { closeUserAccount, updateUserProfile } from '../../src/user-profile-client';
import { validateAndBuildUserProfilePayload } from '../../src/user-profile-validation';
import { useAutoDismiss } from './use-auto-dismiss';

export interface UseUserProfileProps {
  user: User;
  onSuccess?: (updated: User) => void;
}

export function useUserProfile({ user, onSuccess }: UseUserProfileProps) {
  const initial = useMemo(
    () => ({
      name: user.name,
      phone: user.phone ? (extractIndianMobileDigits(user.phone) ?? user.phone) : '',
    }),
    [user]
  );

  const [name, setName] = useState(initial.name);
  const [phone, setPhone] = useState(initial.phone);
  const [saving, setSaving] = useState(false);
  const [closing, setClosing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [closeError, setCloseError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const [showCloseModal, setShowCloseModal] = useState(false);

  useAutoDismiss(successNotice, () => setSuccessNotice(null));

  const hasUnsavedChanges = name !== initial.name || phone !== initial.phone;
  const isDirtyRef = useRef(false);
  isDirtyRef.current = hasUnsavedChanges;

  const resetDraft = () => {
    setName(initial.name);
    setPhone(initial.phone);
    setError(null);
  };

  useEffect(() => {
    if (!isDirtyRef.current) resetDraft();
  }, [initial]);

  const persistProfile = async (): Promise<boolean> => {
    setError(null);
    setSuccessNotice(null);
    const check = validateAndBuildUserProfilePayload({ name, phone });
    if (!check.ok) return setError(check.error), false;
    setSaving(true);
    try {
      const updated = await updateUserProfile(check.payload);
      setSuccessNotice('Profile updated successfully.');
      onSuccess?.(updated);
      return true;
    } catch (err: unknown) {
      setError(err instanceof AuthApiError ? err.message : 'Failed to update profile.');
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
