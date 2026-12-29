'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Studio } from '@snapprint/contracts';
import { AcceptedPaymentMode, isPaymentModeSelectable } from '@snapprint/domain';
import { type FieldErrorMap } from '../../src/form-validation';
import {
  resolveInitialRazorpayFormState,
  savePaymentModeAction,
  verifyAndSaveRazorpayAction,
  type UseRazorpaySettingsOptions,
} from '../../src/razorpay-settings-helpers';
import { useAutoDismiss } from './use-auto-dismiss';

type RazorpayFieldKey = 'keyId' | 'keySecret';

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
  const [synced, setSynced] = useState({
    keyId: initial.initialKeyId,
    isConfirmed: initial.isRazorpayConfirmed,
    mode: initial.mode,
  });
  const [draft, setDraft] = useState({
    keyId: initial.initialKeyId,
    keySecret: '',
    selectedMode: initial.mode,
  });
  const [fieldErrors, setFieldErrors] = useState<FieldErrorMap<RazorpayFieldKey>>({});
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'error' | 'saved'; text: string } | null>(null);
  const fieldRefs = {
    keyId: useRef<HTMLInputElement | null>(null),
    keySecret: useRef<HTMLInputElement | null>(null),
  };

  useAutoDismiss(notice?.kind === 'saved' ? notice : null, () => setNotice(null));

  const modeChanged = draft.selectedMode !== synced.mode;
  const hasCredentialChanges =
    draft.keyId.trim() !== synced.keyId.trim() || draft.keySecret.length > 0;
  const isDirty = hasCredentialChanges || modeChanged;
  const isDirtyRef = useRef(false);
  isDirtyRef.current = isDirty;

  useEffect(() => {
    setSynced({
      keyId: initial.initialKeyId,
      isConfirmed: initial.isRazorpayConfirmed,
      mode: initial.mode,
    });
    if (!isDirtyRef.current)
      setDraft((d) => ({ ...d, keyId: initial.initialKeyId, selectedMode: initial.mode }));
  }, [initial]);

  const applySynced = (
    mode: AcceptedPaymentMode,
    isConfirmed: boolean,
    keyId: string,
    text: string,
    nextStudio?: Studio
  ) => {
    setSynced({ keyId, isConfirmed, mode });
    setDraft({ keyId, keySecret: '', selectedMode: mode });
    setNotice({ kind: 'saved', text });
    if (nextStudio) onStudioSynced?.(nextStudio, keyId);
  };

  const verifyAndSave = () =>
    verifyAndSaveRazorpayAction({
      studioId,
      studio,
      saving,
      ...draft,
      savedMode: synced.mode,
      fieldRefs,
      setSaving,
      setNotice,
      setFieldErrors,
      onSynced: applySynced,
    });

  const saveModeChanges = () =>
    savePaymentModeAction({
      studioId,
      studio,
      saving,
      mode: draft.selectedMode,
      isConfirmed: synced.isConfirmed,
      keyId: synced.keyId || draft.keyId,
      setSaving,
      setNotice,
      onSynced: applySynced,
    });

  return {
    isConfirmed: synced.isConfirmed,
    savedMode: synced.mode,
    ...draft,
    fieldErrors,
    fieldRefs,
    saving,
    notice,
    setNotice,
    hasCredentialChanges,
    hasModeChanges: modeChanged,
    hasUnsavedChanges: isDirty,
    verifyAndSave,
    saveModeChanges,
    setSelectedMode: (m: AcceptedPaymentMode) =>
      isPaymentModeSelectable(m, synced.isConfirmed) &&
      setDraft((d) => ({ ...d, selectedMode: m })),
    setKeyId: (keyId: string) => {
      setDraft((d) => ({ ...d, keyId }));
      if (fieldErrors.keyId) setFieldErrors((p) => ({ ...p, keyId: undefined }));
    },
    setKeySecret: (keySecret: string) => {
      setDraft((d) => ({ ...d, keySecret }));
      if (fieldErrors.keySecret) setFieldErrors((p) => ({ ...p, keySecret: undefined }));
    },
    resetDraft: () => {
      setDraft({ keyId: synced.keyId, keySecret: '', selectedMode: synced.mode });
      setFieldErrors({});
      setNotice(null);
    },
    saveAllChanges: async () =>
      hasCredentialChanges ? verifyAndSave() : Boolean(await saveModeChanges()),
  };
}
