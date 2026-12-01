'use client';

import { useState } from 'react';
import { User, UserAddress } from '@snapprint/contracts';
import { normalizeAddress, validateOptionalIndianMobile, validatePincode } from '@snapprint/domain';
import { AuthApiError } from '../../src/auth-client';
import { closeUserAccount, updateUserProfile } from '../../src/user-profile-client';

export interface UseUserProfileProps {
  user: User;
  onSuccess?: (updated: User) => void;
}

export function useUserProfile({ user, onSuccess }: UseUserProfileProps) {
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [phone, setPhone] = useState(user.phone || '');
  const [addressLine1, setAddressLine1] = useState(user.address?.addressLine1 || '');
  const [addressLine2, setAddressLine2] = useState(user.address?.addressLine2 || '');
  const [city, setCity] = useState(user.address?.city || '');
  const [state, setState] = useState(user.address?.state || '');
  const [pincode, setPincode] = useState(user.address?.pincode || '');

  const [saving, setSaving] = useState(false);
  const [closing, setClosing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [closeError, setCloseError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const [showCloseModal, setShowCloseModal] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessNotice(null);

    const mobileErr = validateOptionalIndianMobile(phone);
    if (mobileErr) {
      setError(mobileErr);
      return;
    }

    const hasAddress = Boolean(
      addressLine1.trim() || city.trim() || state.trim() || pincode.trim()
    );
    if (hasAddress) {
      if (!addressLine1.trim() || !city.trim() || !state.trim() || !pincode.trim()) {
        setError(
          'Please complete all required address fields (Street, City, State, and PIN code).'
        );
        return;
      }
      if (!validatePincode(pincode)) {
        setError('Pincode must be exactly 6 digits.');
        return;
      }
    }

    setSaving(true);
    try {
      const address: UserAddress | null = hasAddress
        ? normalizeAddress({ addressLine1, addressLine2, city, state, pincode })
        : null;

      const updated = await updateUserProfile({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim() || null,
        address,
      });

      setSuccessNotice('Profile updated successfully.');
      onSuccess?.(updated);
    } catch (err: unknown) {
      setError(err instanceof AuthApiError ? err.message : 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleCloseAccount = async (confirmPhrase: 'CLOSE MY ACCOUNT', reason?: string) => {
    setCloseError(null);
    setClosing(true);
    try {
      await closeUserAccount({ confirmPhrase, reason });
      if (typeof window !== 'undefined') {
        window.location.replace('/');
      }
    } catch (err: unknown) {
      setCloseError(err instanceof AuthApiError ? err.message : 'Account closure failed.');
      setClosing(false);
    }
  };

  return {
    name,
    setName,
    email,
    setEmail,
    phone,
    setPhone,
    addressLine1,
    setAddressLine1,
    addressLine2,
    setAddressLine2,
    city,
    setCity,
    state,
    setState,
    pincode,
    setPincode,
    saving,
    closing,
    error,
    closeError,
    successNotice,
    showCloseModal,
    setShowCloseModal: (open: boolean) => {
      if (open) setCloseError(null);
      setShowCloseModal(open);
    },
    handleSubmit,
    handleCloseAccount,
  };
}
