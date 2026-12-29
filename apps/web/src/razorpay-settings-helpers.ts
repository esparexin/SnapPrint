import { ShopPaymentSettings, Studio, StudioSettings } from '@snapprint/contracts';
import {
  AcceptedPaymentMode,
  buildPaymentConfigForMode,
  resolveStudioPaymentFlags,
} from '@snapprint/domain';
import { focusFirstInvalidField } from './form-validation.js';
import {
  StudioApiError,
  StudioOnboardingProfile,
  updateStudioProfile,
  verifyStudioRazorpay,
} from './studio-client';
import { clearStudioCache, fetchStudio } from './workspace-client';

export interface UseRazorpaySettingsOptions {
  studioId: string;
  initialKeyId?: string;
  initialConfirmed?: boolean;
  initialPayment?: Partial<ShopPaymentSettings>;
  initialSettings?: Partial<StudioSettings>;
  studio?: Studio;
  onStudioSynced?: (updated: Studio, keyId: string) => void;
}

export function resolveInitialRazorpayFormState(opts: UseRazorpaySettingsOptions) {
  const initialKeyId =
    opts.initialKeyId ??
    opts.initialPayment?.razorpayKeyId ??
    opts.studio?.payment?.razorpayKeyId ??
    '';
  const flags = resolveStudioPaymentFlags({
    payment: opts.studio?.payment ??
      opts.initialPayment ?? {
        razorpayKeyId: initialKeyId,
        isRazorpayConfirmed: opts.initialConfirmed,
      },
    settings: opts.studio?.settings ?? opts.initialSettings,
  });
  return { initialKeyId, ...flags };
}

export function buildPaymentSavePayload(
  mode: AcceptedPaymentMode,
  isConfirmed: boolean,
  keyId: string
): ShopPaymentSettings {
  const cfg = buildPaymentConfigForMode(mode);
  const trimmedKey = keyId.trim();
  return {
    enableCounterPayment: cfg.enableCounterPayment,
    enableOnlinePayment: cfg.enableOnlinePayment,
    isRazorpayConfirmed: isConfirmed,
    ...(trimmedKey ? { razorpayKeyId: trimmedKey } : {}),
  };
}

export function buildLocalSyncedStudio(
  studio: Studio | undefined,
  mode: AcceptedPaymentMode,
  isConfirmed: boolean,
  keyId: string
): Studio | undefined {
  if (!studio) return undefined;
  const cfg = buildPaymentConfigForMode(mode);
  const trimmedKey = keyId.trim() || studio.payment?.razorpayKeyId;
  return {
    ...studio,
    payment: {
      enableCounterPayment: cfg.enableCounterPayment,
      enableOnlinePayment: cfg.enableOnlinePayment,
      isRazorpayConfirmed: isConfirmed,
      ...(trimmedKey ? { razorpayKeyId: trimmedKey } : {}),
    },
    settings: {
      ...studio.settings,
      paymentPolicy: cfg.paymentPolicy,
      onlinePaymentEnabled: cfg.onlinePaymentEnabled,
      counterPaymentEnabled: cfg.counterPaymentEnabled,
    },
  };
}

export async function refreshSyncedStudio(
  studioId: string,
  studio: Studio | undefined,
  mode: AcceptedPaymentMode,
  isConfirmed: boolean,
  keyId: string
): Promise<{ nextStudio?: Studio; nextKey: string }> {
  clearStudioCache(studioId);
  const fresh = studio ? await fetchStudio(studioId).catch(() => null) : null;
  const nextStudio = fresh?.studio ?? buildLocalSyncedStudio(studio, mode, isConfirmed, keyId);
  return { nextStudio, nextKey: nextStudio?.payment?.razorpayKeyId || keyId };
}

export async function submitVerifyAndSavePayment(params: {
  studioId: string;
  keyId: string;
  keySecret: string;
  selectedMode: AcceptedPaymentMode;
  savedMode: AcceptedPaymentMode;
  studio?: Studio;
}) {
  const trimmedKey = params.keyId.trim();
  const res = await verifyStudioRazorpay(params.studioId, {
    keyId: trimmedKey,
    keySecret: params.keySecret.trim(),
  });
  if (!res.isConfirmed) {
    throw new StudioApiError('Gateway verification failed.', 400, 'GATEWAY_VERIFICATION_FAILED');
  }
  if (params.selectedMode !== params.savedMode) {
    await updateStudioProfile(params.studioId, {
      payment: buildPaymentSavePayload(params.selectedMode, true, trimmedKey),
    });
  }
  return refreshSyncedStudio(params.studioId, params.studio, params.selectedMode, true, trimmedKey);
}

export function validateRazorpayCredentialFields(keyId: string, keySecret: string) {
  const errors: { keyId?: string; keySecret?: string } = {};
  if (!keyId.trim()) errors.keyId = 'Razorpay Key ID is required.';
  if (!keySecret.trim()) errors.keySecret = 'Razorpay Key Secret is required.';
  return errors;
}

type RazorpayNotice = { kind: 'error' | 'saved'; text: string } | null;
type OnSyncedFn = (m: AcceptedPaymentMode, c: boolean, k: string, msg: string, s?: Studio) => void;

interface RazorpayBaseActionParams {
  studioId: string;
  studio?: Studio;
  saving: boolean;
  setSaving: (v: boolean) => void;
  setNotice: (n: RazorpayNotice) => void;
  onSynced: OnSyncedFn;
}

async function runRazorpaySaveTask<T>(
  ctx: Pick<RazorpayBaseActionParams, 'saving' | 'setSaving' | 'setNotice'>,
  fallback: string,
  fn: () => Promise<T>
): Promise<T | null> {
  if (ctx.saving) return null;
  ctx.setNotice(null);
  ctx.setSaving(true);
  try {
    return await fn();
  } catch (err) {
    ctx.setNotice({ kind: 'error', text: err instanceof StudioApiError ? err.message : fallback });
    return null;
  } finally {
    ctx.setSaving(false);
  }
}

export async function verifyAndSaveRazorpayAction(
  params: RazorpayBaseActionParams & {
    keyId: string;
    keySecret: string;
    selectedMode: AcceptedPaymentMode;
    savedMode: AcceptedPaymentMode;
    fieldRefs: {
      keyId: { current: HTMLElement | null };
      keySecret: { current: HTMLElement | null };
    };
    setFieldErrors: (e: { keyId?: string; keySecret?: string }) => void;
  }
): Promise<boolean> {
  if (params.saving) return false;
  const errs = validateRazorpayCredentialFields(params.keyId, params.keySecret);
  if (errs.keyId || errs.keySecret) {
    params.setFieldErrors(errs);
    params.setNotice(null);
    focusFirstInvalidField(['keyId', 'keySecret'], errs, params.fieldRefs);
    return false;
  }
  params.setFieldErrors({});
  const res = await runRazorpaySaveTask(params, 'Gateway handshake failed.', () =>
    submitVerifyAndSavePayment(params)
  );
  if (!res) return false;
  params.onSynced(
    params.selectedMode,
    true,
    res.nextKey,
    '✓ Razorpay credentials verified and saved.',
    res.nextStudio
  );
  return true;
}

export async function savePaymentModeAction(
  params: RazorpayBaseActionParams & {
    mode: AcceptedPaymentMode;
    isConfirmed: boolean;
    keyId: string;
  }
): Promise<StudioOnboardingProfile | null> {
  const res = await runRazorpaySaveTask(params, 'Failed to save payment settings.', () =>
    submitSavePaymentMode(params)
  );
  if (!res) return null;
  params.onSynced(
    params.mode,
    params.isConfirmed,
    res.nextKey,
    '✓ Payment settings saved.',
    res.nextStudio
  );
  return res.profile;
}

export async function submitSavePaymentMode(params: {
  studioId: string;
  mode: AcceptedPaymentMode;
  isConfirmed: boolean;
  keyId: string;
  studio?: Studio;
}): Promise<{ profile: StudioOnboardingProfile; nextStudio?: Studio; nextKey: string }> {
  const profile = await updateStudioProfile(params.studioId, {
    payment: buildPaymentSavePayload(params.mode, params.isConfirmed, params.keyId),
  });
  const synced = await refreshSyncedStudio(
    params.studioId,
    params.studio,
    params.mode,
    params.isConfirmed,
    params.keyId
  );
  return { profile, ...synced };
}
