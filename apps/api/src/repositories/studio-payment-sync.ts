import { ShopPaymentSettings, StudioSettings, StudioSettingsSchema } from '@snapprint/contracts';
import { resolveStudioPaymentFlags } from '@snapprint/domain';
import type { StudioDocument } from './studio.repository.js';

export function buildSyncedPaymentAndSettingsForProfile(
  current: StudioDocument,
  incomingPayment: ShopPaymentSettings
): { payment: ShopPaymentSettings; settings: StudioSettings } {
  const isConfirmed = Boolean(current.payment?.isRazorpayConfirmed);
  const resolved = resolveStudioPaymentFlags({
    payment: {
      enableCounterPayment: incomingPayment.enableCounterPayment,
      enableOnlinePayment: Boolean(incomingPayment.enableOnlinePayment) && isConfirmed,
      isRazorpayConfirmed: isConfirmed,
    },
  });

  return {
    payment: {
      ...current.payment,
      enableCounterPayment: resolved.enableCounterPayment,
      enableOnlinePayment: resolved.enableOnlinePayment,
      isRazorpayConfirmed: isConfirmed,
      ...((incomingPayment.razorpayKeyId ?? current.payment?.razorpayKeyId)
        ? { razorpayKeyId: incomingPayment.razorpayKeyId ?? current.payment?.razorpayKeyId }
        : {}),
    },
    settings: {
      ...current.settings,
      currency: current.settings?.currency ?? 'INR',
      autoApproveOrders: current.settings?.autoApproveOrders ?? false,
      counterPaymentEnabled: resolved.enableCounterPayment,
      onlinePaymentEnabled: resolved.enableOnlinePayment,
      paymentPolicy: resolved.paymentPolicy,
    },
  };
}

export function buildSyncedPaymentAndSettingsOnSettingsPatch(
  currentDoc: StudioDocument,
  patch: Partial<StudioSettings>
): { settings: StudioSettings; payment?: ShopPaymentSettings } {
  const baseNext = StudioSettingsSchema.parse({ ...currentDoc.settings, ...patch });
  if (
    patch.counterPaymentEnabled === undefined &&
    patch.onlinePaymentEnabled === undefined &&
    patch.paymentPolicy === undefined
  ) {
    return { settings: baseNext };
  }

  const curFlags = resolveStudioPaymentFlags(currentDoc);
  const counterEnabled = patch.counterPaymentEnabled ?? curFlags.enableCounterPayment;
  const onlineEnabled = patch.onlinePaymentEnabled ?? curFlags.enableOnlinePayment;
  const resolved = resolveStudioPaymentFlags({
    payment: currentDoc.payment
      ? {
          ...currentDoc.payment,
          enableCounterPayment: counterEnabled,
          enableOnlinePayment: onlineEnabled,
        }
      : undefined,
    settings: {
      ...baseNext,
      counterPaymentEnabled: counterEnabled,
      onlinePaymentEnabled: onlineEnabled,
    },
  });

  return {
    settings: {
      ...baseNext,
      counterPaymentEnabled: resolved.enableCounterPayment,
      onlinePaymentEnabled: resolved.enableOnlinePayment,
      paymentPolicy: patch.paymentPolicy ?? resolved.paymentPolicy,
    },
    ...(currentDoc.payment
      ? {
          payment: {
            ...currentDoc.payment,
            enableCounterPayment: resolved.enableCounterPayment,
            enableOnlinePayment: resolved.enableOnlinePayment,
          },
        }
      : {}),
  };
}
