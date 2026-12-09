'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Studio } from '@snapprint/contracts';
import { AcceptedPaymentMode, isPaymentModeSelectable } from '@snapprint/domain';
import {
  resolveInitialRazorpayFormState,
  submitSavePaymentMode,
  submitVerifyAndSavePayment,
  type UseRazorpaySettingsOptions,
} from '../../src/razorpay-settings-helpers';
import { StudioApiError, StudioOnboardingProfile } from '../../src/studio-client';
import { useAutoDismiss } from './use-auto-dismiss';

export function useRazorpaySettingsForm(opts: UseRazorpaySettingsOptions) {
  const { studioId, studio, onStudioSynced } = opts;
  const initial = useMemo(
    () => resolveInitialRazorpayFormState(opts),
    [
      opts.initialKeyId,
      opts.initialConfirmed,
      opts.initialPayment,
      opts.initialSettings,
      studio?.payment,
      studio?.settings,
    ]
  );
  const { initialKeyId } = initial;
  const [savedKeyId, setSavedKeyId] = useState(initialKeyId);
  const [isConfirmed, setIsConfirmed] = useState(initial.isRazorpayConfirmed);
  const [savedMode, setSavedMode] = useState<AcceptedPaymentMode>(initial.mode);
  const [selectedMode, setSelectedModeState] = useState<AcceptedPaymentMode>(initial.mode);
  const [keyId, setKeyId] = useState(initialKeyId);
  const [keySecret, setKeySecret] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'error' | 'saved'; text: string } | null>(null);

  useAutoDismiss(notice?.kind === 'saved' ? notice : null, () => setNotice(null));

  const modeChanged = selectedMode !== savedMode;
  const isDirty = keyId.trim() !== savedKeyId.trim() || keySecret.length > 0 || modeChanged;
  const isDirtyRef = useRef(false);
  isDirtyRef.current = isDirty;

  useEffect(() => {
    setSavedKeyId(initialKeyId);
    setIsConfirmed(initial.isRazorpayConfirmed);
    setSavedMode(initial.mode);
    if (!isDirtyRef.current) {
      setKeyId(initialKeyId);
      setSelectedModeState(initial.mode);
    }
  }, [initialKeyId, initial.isRazorpayConfirmed, initial.mode]);

  const setSelectedMode = (mode: AcceptedPaymentMode) => {
    if (isPaymentModeSelectable(mode, isConfirmed)) setSelectedModeState(mode);
  };
  const resetDraft = () => (
    setKeyId(savedKeyId), setKeySecret(''), setSelectedModeState(savedMode), setNotice(null)
  );
  const applySynced = (
    mode: AcceptedPaymentMode,
    confirmed: boolean,
    nextKey: string,
    nextStudio?: Studio
  ) => {
    setSavedKeyId(nextKey);
    setKeyId(nextKey);
    setKeySecret('');
    setIsConfirmed(confirmed);
    setSavedMode(mode);
    setSelectedModeState(mode);
    if (nextStudio) onStudioSynced?.(nextStudio, nextKey);
  };

  const runSave = async <T>(fallback: string, fn: () => Promise<T>): Promise<T | null> => {
    if (saving) return null;
    setNotice(null);
    setSaving(true);
    try {
      return await fn();
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof StudioApiError ? err.message : fallback });
      return null;
    } finally {
      setSaving(false);
    }
  };

  const verifyAndSave = async (): Promise<boolean> => {
    if (saving) return false;
    if (!keyId.trim() || !keySecret.trim()) {
      return (
        setNotice({ kind: 'error', text: 'Please provide both Razorpay Key ID and Secret.' }), false
      );
    }
    const res = await runSave('Gateway handshake failed.', () =>
      submitVerifyAndSavePayment({ studioId, keyId, keySecret, selectedMode, savedMode, studio })
    );
    if (!res) return false;
    applySynced(selectedMode, true, res.nextKey, res.nextStudio);
    setNotice({ kind: 'saved', text: '✓ Razorpay credentials verified and saved.' });
    return true;
  };

  const saveModeChanges = async (): Promise<StudioOnboardingProfile | null> => {
    const res = await runSave('Failed to save payment settings.', () =>
      submitSavePaymentMode({
        studioId,
        mode: selectedMode,
        isConfirmed,
        keyId: savedKeyId || keyId,
        studio,
      })
    );
    if (!res) return null;
    applySynced(selectedMode, isConfirmed, res.nextKey, res.nextStudio);
    setNotice({ kind: 'saved', text: '✓ Payment settings saved.' });
    return res.profile;
  };

  const hasCredentialChanges = keyId.trim() !== savedKeyId.trim() || keySecret.length > 0;
  return {
    isConfirmed,
    savedMode,
    selectedMode,
    setSelectedMode,
    keyId,
    setKeyId,
    keySecret,
    setKeySecret,
    saving,
    notice,
    setNotice,
    hasCredentialChanges,
    hasModeChanges: modeChanged,
    hasUnsavedChanges: isDirty,
    resetDraft,
    verifyAndSave,
    saveModeChanges,
    saveAllChanges: async () =>
      hasCredentialChanges ? verifyAndSave() : Boolean(await saveModeChanges()),
  };
}
